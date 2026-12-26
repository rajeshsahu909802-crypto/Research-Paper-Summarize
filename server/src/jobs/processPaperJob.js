import { Paper } from '../models/Paper.js';
import { Chunk } from '../models/Chunk.js';
import { Summary } from '../models/Summary.js';
import { PAPER_STATUSES } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { extractPdfDocument } from '../services/pdf/pdfExtractor.js';
import { segmentDocumentPages } from '../services/pdf/chunker.js';
import { createEmbeddingProvider } from '../services/embeddings/embeddingProvider.js';
import { createLlmProvider } from '../services/ai/llmProvider.js';
import { retrieveFieldContexts } from '../services/rag/vectorRetriever.js';
import { generateVerifiedSummary } from '../services/summarization/summarizationPipeline.js';

async function updatePaperStatus(paperId, status, message, extra = {}) {
  await Paper.findByIdAndUpdate(paperId, {
    $set: {
      status,
      statusMessage: message,
      ...extra,
    },
    $push: {
      statusHistory: {
        status,
        message,
        timestamp: new Date(),
      },
    },
  });
}

/**
 * Executes the complete research paper processing pipeline for a single paper.
 * Supports both uploaded PDFs, URL-fetched PDFs, and pre-extracted URL HTML articles.
 */
export async function runPaperProcessingPipeline({ paperId, userId, forceRegenerate = false }) {
  const paper = await Paper.findOne({ _id: paperId, userId }).select('+pages');
  if (!paper) {
    logger.warn('Processing skipped: paper not found or unauthorized', { paperId });
    return;
  }

  try {
    // 1. Check completed summary cache by fileHash for the same user (unless forceRegenerate)
    if (!forceRegenerate && paper.fileHash) {
      const cachedSummary = await Summary.findOne({
        userId,
        fileHash: paper.fileHash,
        paperId: { $ne: paper._id },
        validationStatus: 'verified',
      }).lean();

      if (cachedSummary) {
        await updatePaperStatus(
          paper._id,
          PAPER_STATUSES.COMPLETED,
          'Reused verified cached summary for identical document hash.',
          { errorMessage: null }
        );
        await Summary.findOneAndUpdate(
          { paperId: paper._id, userId },
          {
            userId,
            paperId: paper._id,
            fileHash: paper.fileHash,
            objective: cachedSummary.objective,
            methodology: cachedSummary.methodology,
            findings: cachedSummary.findings,
            limitations: cachedSummary.limitations,
            takeaways: cachedSummary.takeaways,
            evidence: cachedSummary.evidence,
            needsReview: false,
            attempts: cachedSummary.attempts,
            validationHistory: cachedSummary.validationHistory,
            warnings: [],
            validationStatus: 'verified',
            modelMetadata: cachedSummary.modelMetadata,
          },
          { upsert: true, new: true }
        );
        return;
      }
    }

    // 2. Step 1: Extract text page-by-page (if not already extracted from HTML URL)
    let pages = paper.pages || [];
    if (paper.sourceType !== 'url_html' || pages.length === 0) {
      await updatePaperStatus(
        paper._id,
        PAPER_STATUSES.EXTRACTING_TEXT,
        'Extracting text page-by-page and detecting sections.',
        { errorMessage: null }
      );

      const extracted = await extractPdfDocument(paper.filePath, paper.title);
      pages = extracted.pages;

      await Paper.findByIdAndUpdate(paper._id, {
        $set: {
          title: extracted.title || paper.title,
          authors: extracted.authors.length ? extracted.authors : paper.authors,
          abstract: extracted.abstract || paper.abstract,
          pageCount: extracted.pageCount,
          pages,
          isScannedPdf: extracted.isScannedPdf,
          ocrUsed: extracted.ocrUsed,
        },
      });
    }

    // 3. Step 2: Segment document into 500-800 token chunks
    await updatePaperStatus(
      paper._id,
      PAPER_STATUSES.SEGMENTING_DOCUMENT,
      'Segmenting document into coherent section-aware chunks.'
    );

    const segmentedChunks = segmentDocumentPages(pages);
    if (segmentedChunks.length === 0) {
      throw new Error('Document segmentation produced zero readable chunks.');
    }

    // 4. Step 3: Generate embeddings (reuse existing chunks if already embedded & not regenerating)
    await updatePaperStatus(
      paper._id,
      PAPER_STATUSES.GENERATING_EMBEDDINGS,
      `Generating vector embeddings for ${segmentedChunks.length} chunks.`
    );

    const embeddingProvider = createEmbeddingProvider();
    const existingChunkCount = await Chunk.countDocuments({ paperId: paper._id, userId });

    if (existingChunkCount === 0 || forceRegenerate) {
      const vectors = await embeddingProvider.embedTexts(segmentedChunks.map((c) => c.text));
      await Chunk.deleteMany({ paperId: paper._id, userId });
      await Chunk.insertMany(
        segmentedChunks.map((chunk, idx) => ({
          userId,
          paperId: paper._id,
          chunkIndex: chunk.chunkIndex,
          section: chunk.section,
          page: chunk.page,
          tokenEstimate: chunk.tokenEstimate,
          text: chunk.text,
          embedding: vectors[idx],
        }))
      );
    }

    // 5. Step 4: Field-specific vector retrieval
    await updatePaperStatus(
      paper._id,
      PAPER_STATUSES.RETRIEVING_CONTENT,
      'Retrieving relevant chunks per summary section via vector search.'
    );

    const { contexts: fieldContexts } = await retrieveFieldContexts({
      paperId: paper._id,
      userId,
      embeddingProvider,
      topK: 5,
    });

    // 6. Step 5 & 6: AI Summarization + Evidence Verification + Self-Correction Loop
    const llmProvider = createLlmProvider();
    const result = await generateVerifiedSummary({
      fieldContexts,
      pages,
      llmProvider,
      maxCorrectionRetries: 3,
      onStageChange: async (status, msg) => {
        await updatePaperStatus(paper._id, status, msg);
      },
    });

    await Summary.findOneAndUpdate(
      { paperId: paper._id, userId },
      {
        userId,
        paperId: paper._id,
        fileHash: paper.fileHash,
        objective: result.objective,
        methodology: result.methodology,
        findings: result.findings,
        limitations: result.limitations,
        takeaways: result.takeaways,
        evidence: result.evidence,
        needsReview: result.needsReview,
        attempts: result.attempts,
        validationHistory: result.validationHistory,
        warnings: result.warnings,
        validationStatus: result.validationStatus,
        modelMetadata: {
          llmProvider: llmProvider.provider,
          llmModel: llmProvider.model,
          embeddingModel: embeddingProvider.model,
        },
      },
      { upsert: true, new: true }
    );

    if (result.needsReview) {
      await updatePaperStatus(
        paper._id,
        PAPER_STATUSES.NEEDS_HUMAN_REVIEW,
        'Summary generated, but one or more claims could not be fully verified after retries. Human review required.',
        { errorMessage: null, processingJobId: null }
      );
    } else {
      await updatePaperStatus(
        paper._id,
        PAPER_STATUSES.COMPLETED,
        'Summary generated and all supporting evidence verified against source text.',
        { errorMessage: null, processingJobId: null }
      );
    }
  } catch (err) {
    logger.error('Paper processing pipeline failed', {
      paperId: paper._id.toString(),
      message: err.message,
      code: err.code,
    });
    await updatePaperStatus(
      paper._id,
      PAPER_STATUSES.FAILED,
      err.message || 'Processing failed due to an unexpected error.',
      { errorMessage: err.message, processingJobId: null }
    );
  }
}
