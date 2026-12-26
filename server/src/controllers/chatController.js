import { Paper } from '../models/Paper.js';
import { Summary } from '../models/Summary.js';
import { AppError } from '../utils/errors.js';
import { isValidObjectId } from '../utils/validators.js';
import { createEmbeddingProvider } from '../services/embeddings/embeddingProvider.js';
import { createLlmProvider } from '../services/ai/llmProvider.js';
import { retrieveRelevantChunks } from '../services/rag/vectorRetriever.js';
import { parseStrictJson, verifyEvidenceAgainstPages } from '../services/validation/evidenceVerifier.js';

const CHAT_SYSTEM_PROMPT =
  "You are a meticulous research-paper Q&A assistant. Answer the user's question using ONLY the provided document excerpts. Never use outside knowledge. If the excerpts do not contain the answer, say 'Not stated in the provided paper.' Copy numbers, units, sample sizes, and p-values verbatim. Return strictly valid JSON: {\"answer\":\"...\",\"citations\":[{\"section\":\"\",\"page\":null,\"quote\":\"exact verbatim quote from excerpt\"}]}.";

const PUBLIC_FAQ = [
  {
    match: /(how.*work|workflow|step|start)/i,
    answer:
      'Upload a PDF or paste an arXiv/paper URL. The backend extracts text page-by-page, embeds chunks in MongoDB Atlas Vector Search, runs field-specific RAG summarization, and verifies every quotation with up to 3 self-correction retries.',
  },
  {
    match: /(url|arxiv|link|import)/i,
    answer:
      'You can upload PDF files (up to 25 MB) or import papers via direct PDF URLs, arXiv /abs/ links (auto-converted to PDF), and public HTML research articles.',
  },
  {
    match: /(verif|hallucinat|quote|evidence|review)/i,
    answer:
      'Every claim is checked deterministically against extracted PDF text for verbatim quotes and exact statistics. Claims that fail after 3 retries flag the paper as "Needs human review".',
  },
  {
    match: /(privacy|delete|secure|data)/i,
    answer:
      'Documents, embeddings, and summaries are strictly scoped to your authenticated account. Deleting a paper removes its database records, embeddings, and stored PDF file.',
  },
];

export async function publicChat(req, res, next) {
  try {
    const question = String(req.body?.question || '').trim();
    if (!question) {
      throw new AppError('Please enter a question.', 400, 'EMPTY_QUESTION');
    }

    for (const item of PUBLIC_FAQ) {
      if (item.match.test(question)) {
        return res.json({
          success: true,
          data: { answer: item.answer, citations: [] },
        });
      }
    }

    return res.json({
      success: true,
      data: {
        answer:
          'I can help explain how PDF/URL uploads, MongoDB Atlas Vector Search RAG, evidence verification, and exports work. Sign in to ask grounded Q&A directly against your uploaded research papers.',
        citations: [],
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function askPaperChatbot(req, res, next) {
  try {
    const question = String(req.body?.question || '').trim();
    const { paperId } = req.body || {};

    if (!question) {
      throw new AppError('Please enter a question.', 400, 'EMPTY_QUESTION');
    }

    let targetPaper = null;
    if (paperId && paperId !== 'all') {
      if (!isValidObjectId(paperId)) {
        throw new AppError('Invalid paperId.', 400, 'INVALID_ID');
      }
      targetPaper = await Paper.findOne({ _id: paperId, userId: req.userId }).select('+pages').lean();
      if (!targetPaper) {
        throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
      }
    } else {
      targetPaper = await Paper.findOne({ userId: req.userId }).sort({ updatedAt: -1 }).select('+pages').lean();
      if (!targetPaper) {
        return res.json({
          success: true,
          data: {
            answer: 'You have not uploaded any research papers yet. Upload a PDF or import a URL to start asking paper-specific questions.',
            citations: [],
          },
        });
      }
    }

    // Retrieve top-5 relevant chunks scoped strictly to this paper & authenticated user
    const embeddingProvider = createEmbeddingProvider();
    const llmProvider = createLlmProvider();
    const queryVector = await embeddingProvider.embedQuery(question);
    const { chunks } = await retrieveRelevantChunks({
      paperId: targetPaper._id,
      userId: req.userId,
      queryEmbedding: queryVector,
      topK: 5,
    });

    if (!chunks.length) {
      const summary = await Summary.findOne({ paperId: targetPaper._id, userId: req.userId }).lean();
      return res.json({
        success: true,
        data: {
          answer: summary
            ? `This paper's chunks are not indexed yet, but its summary objective is: ${summary.objective}`
            : 'This paper has not finished indexing yet. Wait for processing to complete and try again.',
          citations: [],
        },
      });
    }

    const contextBlock = chunks
      .map((c, idx) => `[Excerpt ${idx + 1} | Section: ${c.section} | Page: ${c.page ?? 'N/A'}]\n${c.text}`)
      .join('\n\n');

    const raw = await llmProvider.generateJson({
      systemPrompt: CHAT_SYSTEM_PROMPT,
      userPrompt: `PAPER TITLE: ${targetPaper.title}\nUSER QUESTION: ${question}\n\nDOCUMENT EXCERPTS:\n${contextBlock}`,
      temperature: 0.1,
    });

    const parsed = parseStrictJson(raw);
    const answer = parsed.ok && parsed.data.answer ? String(parsed.data.answer) : 'Unable to parse model answer.';
    const rawCitations = parsed.ok && Array.isArray(parsed.data.citations) ? parsed.data.citations : [];

    // Deterministically verify every returned citation quote against the extracted PDF pages
    const verified = verifyEvidenceAgainstPages(
      rawCitations.map((c) => ({
        claim: question,
        section: c.section || 'Unknown',
        page: c.page ?? null,
        quote: c.quote || '',
      })),
      targetPaper.pages || []
    );

    return res.json({
      success: true,
      data: {
        paperId: targetPaper._id,
        paperTitle: targetPaper.title,
        answer,
        citations: verified.evidence.map((e) => ({
          paperId: targetPaper._id,
          section: e.section,
          page: e.matchedPage || e.page,
          quote: e.quote,
          verificationStatus: e.verificationStatus,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
}
