import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  validateEmail,
  validatePassword,
  validateName,
  isValidObjectId,
  validatePaperUrl,
  normalizeAcademicUrl,
} from '../server/src/utils/validators.js';
import {
  detectSectionHeading,
  annotatePagesWithSections,
  extractMetadataFromText,
  isLikelyScannedPdf,
} from '../server/src/services/pdf/pdfTextUtils.js';
import { segmentDocumentPages, estimateTokens } from '../server/src/services/pdf/chunker.js';
import { cosineSimilarity, rankChunksByVector } from '../server/src/services/rag/vectorMath.js';
import {
  parseStrictJson,
  validateSummarySchema,
  verifyEvidenceAgainstPages,
  extractQuantitativeTokens,
  normalizeLimitations,
} from '../server/src/services/validation/evidenceVerifier.js';
import { generateVerifiedSummary } from '../server/src/services/summarization/summarizationPipeline.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SAMPLE_PDF_PATH = path.join(__dirname, 'fixtures', 'sample-research-paper.pdf');

describe('1. Auth, Input & URL SSRF Validation', () => {
  it('validates registration email, name, and strong password rules', () => {
    assert.equal(validateEmail('researcher@university.edu'), true);
    assert.equal(validateEmail('invalid-email'), false);
    assert.equal(validateName('Dr. Ada Lovelace'), true);
    assert.equal(validateName('A'), false);
    assert.equal(validatePassword('SecurePass123').valid, true);
    assert.equal(validatePassword('short1').valid, false);
    assert.equal(validatePassword('NoDigitsHere').valid, false);
    assert.equal(isValidObjectId('507f1f77bcf86cd799439011'), true);
    assert.equal(isValidObjectId('not-an-id'), false);
  });

  it('normalizes arXiv abstract URLs to direct PDF links and blocks SSRF targets', () => {
    const arxiv = validatePaperUrl('https://arxiv.org/abs/1706.03762');
    assert.equal(arxiv.valid, true);
    assert.equal(arxiv.normalizedUrl, 'https://arxiv.org/pdf/1706.03762.pdf');
    assert.equal(normalizeAcademicUrl('https://arxiv.org/abs/2303.08774/'), 'https://arxiv.org/pdf/2303.08774.pdf');

    assert.equal(validatePaperUrl('http://localhost:5000/secret').valid, false);
    assert.equal(validatePaperUrl('http://127.0.0.1/admin').valid, false);
    assert.equal(validatePaperUrl('http://169.254.169.254/latest/meta-data').valid, false);
    assert.equal(validatePaperUrl('http://192.168.1.10/paper.pdf').valid, false);
    assert.equal(validatePaperUrl('file:///etc/passwd').valid, false);
  });
});

describe('2. PDF Text Extraction, Section Detection & Scanned PDF Detection', () => {
  it('detects standard academic section headings and annotates pages accurately', () => {
    assert.equal(detectSectionHeading('Abstract'), 'Abstract');
    assert.equal(detectSectionHeading('1. Introduction'), 'Introduction');
    assert.equal(detectSectionHeading('3. Methodology'), 'Methodology');
    assert.equal(detectSectionHeading('4. Experimental Results'), 'Results');
    assert.equal(detectSectionHeading('5. Limitations and Future Work'), 'Limitations');
    assert.equal(detectSectionHeading('6. Conclusion'), 'Conclusion');

    const pages = annotatePagesWithSections([
      {
        pageNumber: 1,
        text: 'Neural Retrieval for Clinical Triage\nAbstract\nThis study evaluates retrieval-augmented triage across n=420 clinical cases with 94.2% sensitivity.\n1. Introduction\nClinical triage requires fast, accurate evidence.',
      },
      {
        pageNumber: 2,
        text: '2. Methodology\nWe evaluated 420 anonymized patient charts from two teaching hospitals.\n3. Results\nOur system achieved 94.2% sensitivity (p < 0.001).',
      },
    ]);

    assert.equal(pages.length, 2);
    assert.ok(pages[0].sections.includes('Abstract'));
    assert.ok(pages[1].sections.includes('Methodology'));
    assert.ok(pages[1].sections.includes('Results'));

    const meta = extractMetadataFromText(pages, {}, 'Fallback');
    assert.equal(meta.title, 'Neural Retrieval for Clinical Triage');
    assert.ok(meta.abstract.includes('n=420'));
  });

  it('flags scanned or image-only PDFs honestly instead of pretending success', () => {
    assert.equal(isLikelyScannedPdf([{ pageNumber: 1, text: '   ' }, { pageNumber: 2, text: '1' }]), true);
    assert.equal(
      isLikelyScannedPdf([
        {
          pageNumber: 1,
          text: 'This is a normal digital research paper page with substantial extractable academic text.',
        },
      ]),
      false
    );
  });
});

describe('3. Sentence-Aware Document Chunking & Vector Ownership Isolation', () => {
  it('segments pages into coherent chunks preserving section and page metadata', () => {
    const longSentence =
      'Our randomized controlled study evaluated 420 participants across two university clinics using a standardized protocol. ';
    const pages = [
      {
        pageNumber: 1,
        text: `1. Introduction\n${longSentence.repeat(30)}`,
      },
      {
        pageNumber: 2,
        text: `2. Results\n${longSentence.repeat(25)}`,
      },
    ];

    const chunks = segmentDocumentPages(pages, { targetMinTokens: 500, targetMaxTokens: 800 });
    assert.ok(chunks.length >= 2);
    assert.equal(chunks[0].section, 'Introduction');
    assert.equal(chunks[0].page, 1);
    assert.ok(chunks.some((c) => c.section === 'Results' && c.page === 2));
    assert.ok(estimateTokens(chunks[0].text) <= 850);
  });

  it('enforces strict paperId and userId isolation during vector retrieval', () => {
    assert.ok(Math.abs(cosineSimilarity([1, 0], [1, 0]) - 1) < 1e-6);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);

    const chunks = [
      { paperId: 'paperA', userId: 'user1', chunkIndex: 0, section: 'Results', page: 2, text: 'User 1 result', embedding: [0.95, 0.05] },
      { paperId: 'paperA', userId: 'user2', chunkIndex: 0, section: 'Results', page: 2, text: 'User 2 secret', embedding: [1.0, 0.0] },
      { paperId: 'paperB', userId: 'user1', chunkIndex: 0, section: 'Results', page: 1, text: 'Other paper', embedding: [1.0, 0.0] },
    ];

    const user1Results = rankChunksByVector(chunks, [1, 0], { paperId: 'paperA', userId: 'user1', topK: 5 });
    assert.equal(user1Results.length, 1);
    assert.equal(user1Results[0].text, 'User 1 result');

    const unauthorized = rankChunksByVector(chunks, [1, 0], { paperId: 'paperA', userId: 'user3', topK: 5 });
    assert.equal(unauthorized.length, 0);
  });
});

describe('4. JSON Validation, Evidence Matching & Quantitative Preservation', () => {
  it('validates strict JSON parsing and schema compliance', () => {
    assert.equal(parseStrictJson('not json').ok, false);
    assert.equal(parseStrictJson('```json\n{"objective":"Test"}\n```').ok, true);

    const invalid = validateSummarySchema({ objective: '', methodology: 'M' });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.length >= 4);
  });

  it('verifies verbatim quotes and detects hallucinated quotes or altered numbers', () => {
    const pages = [
      {
        pageNumber: 1,
        text: 'Abstract: We evaluated n=420 clinical cases and achieved 94.2% sensitivity (p < 0.001) compared to baseline.',
      },
    ];

    const nums = extractQuantitativeTokens('Achieved 94.2% sensitivity across n=420 cases (p < 0.001).');
    assert.ok(nums.includes('94.2%'));
    assert.ok(nums.includes('n=420'));
    assert.ok(nums.includes('p<0.001'));

    const verified = verifyEvidenceAgainstPages(
      [
        {
          claim: 'The system achieved 94.2% sensitivity on n=420 cases (p < 0.001).',
          section: 'Abstract',
          page: 1,
          quote: 'We evaluated n=420 clinical cases and achieved 94.2% sensitivity (p < 0.001)',
        },
        {
          claim: 'The system achieved 99.9% accuracy on n=5000 cases.',
          section: 'Results',
          page: 1,
          quote: 'We achieved 99.9% accuracy on 5000 patients in a nationwide trial.',
        },
      ],
      pages
    );

    assert.equal(verified.stats.verifiedCount, 1);
    assert.equal(verified.stats.unverifiedCount, 1);
    assert.equal(verified.evidence[0].verificationStatus, 'verified');
    assert.equal(verified.evidence[0].matchedPage, 1);
    assert.equal(verified.evidence[1].verificationStatus, 'unverified');
    assert.equal(verified.evidence[1].numericCheckPassed, false);
  });

  it('separates explicitly stated author limitations from inferred observations', () => {
    const normalized = normalizeLimitations([
      'Sample was limited to two urban hospitals.',
      'Inferred: Generalizability to rural clinics was not evaluated.',
    ]);
    assert.equal(normalized[0].sourceType, 'author_stated');
    assert.equal(normalized[1].sourceType, 'inferred');
    assert.equal(normalized[1].text, 'Generalizability to rural clinics was not evaluated.');
  });
});

describe('5. Self-Correction Loop & End-to-End Sample PDF Pipeline', () => {
  it('recovers from an unsupported claim on retry 1 and marks summary verified', async () => {
    const pages = [
      {
        pageNumber: 1,
        text: 'Abstract\nWe propose MedRAG to summarize radiology notes. Across n=310 patients, MedRAG reduced reading time by 38.5% (p < 0.001).\nLimitations\nOnly English-language radiology reports from one hospital were included.',
      },
    ];
    const fieldContexts = {
      objective: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      methodology: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      findings: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      limitations: [{ section: 'Limitations', page: 1, text: pages[0].text }],
      takeaways: [{ section: 'Abstract', page: 1, text: pages[0].text }],
    };

    let synthesisAndRepairCalls = 0;
    const mockLlmProvider = {
      provider: 'test-mock',
      model: 'mock-v1',
      async generateJson({ userPrompt }) {
        if (userPrompt.includes('Audit each claim')) {
          return JSON.stringify({
            results: [{ index: 0, classification: 'SUPPORTED', reason: 'Matches source verbatim.' }],
            summary: 'All claims verified.',
          });
        }
        if (userPrompt.startsWith('Extract ONLY')) {
          return JSON.stringify({ field: 'extracted', content: 'MedRAG', evidence: [] });
        }
        synthesisAndRepairCalls += 1;
        if (synthesisAndRepairCalls === 1) {
          // Deliberately return a fabricated quote/number on attempt 1
          return JSON.stringify({
            objective: 'Summarize radiology notes using MedRAG.',
            methodology: 'Evaluated on n=310 patients.',
            findings: ['Reduced reading time by 75% (fabricated).'],
            limitations: [{ text: 'Single hospital English reports only.', sourceType: 'author_stated' }],
            takeaways: ['MedRAG saves time.', 'Further multi-site validation is needed.', 'Works on English notes.'],
            evidence: [
              {
                field: 'findings',
                claim: 'Reduced reading time by 75%.',
                section: 'Abstract',
                page: 1,
                quote: 'MedRAG cut reading time by 75% across ten hospitals.',
                verificationStatus: 'pending',
              },
            ],
          });
        }
        // Repair attempt 1 fixes the quote and exact number
        return JSON.stringify({
          objective: 'Summarize radiology notes using MedRAG.',
          methodology: 'Evaluated across n=310 patients.',
          findings: ['MedRAG reduced reading time by 38.5% (p < 0.001).'],
          limitations: [{ text: 'Only English-language radiology reports from one hospital were included.', sourceType: 'author_stated' }],
          takeaways: [
            'MedRAG reduced radiology note reading time by 38.5% (p < 0.001).',
            'Evaluation covered n=310 patients.',
            'Results are currently limited to single-hospital English reports.',
          ],
          evidence: [
            {
              field: 'findings',
              claim: 'MedRAG reduced reading time by 38.5% (p < 0.001) across n=310 patients.',
              section: 'Abstract',
              page: 1,
              quote: 'Across n=310 patients, MedRAG reduced reading time by 38.5% (p < 0.001).',
              verificationStatus: 'pending',
            },
          ],
        });
      },
    };

    const result = await generateVerifiedSummary({
      fieldContexts,
      pages,
      llmProvider: mockLlmProvider,
      maxCorrectionRetries: 3,
    });

    assert.equal(result.validationStatus, 'verified');
    assert.equal(result.needsReview, false);
    assert.equal(result.attempts, 2);
    assert.equal(result.evidence[0].verificationStatus, 'verified');
  });

  it('caps retries at 3 and marks paper as Needs Human Review when claims stay unverified', async () => {
    const pages = [{ pageNumber: 1, text: 'Abstract\nThis paper studies solar cell durability over 12 months.' }];
    const fieldContexts = {
      objective: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      methodology: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      findings: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      limitations: [{ section: 'Abstract', page: 1, text: pages[0].text }],
      takeaways: [{ section: 'Abstract', page: 1, text: pages[0].text }],
    };

    const stubbornMockLlm = {
      provider: 'test-mock',
      model: 'mock-stubborn',
      async generateJson({ userPrompt }) {
        if (userPrompt.includes('Audit each claim')) {
          return JSON.stringify({
            results: [{ index: 0, classification: 'UNSUPPORTED', reason: 'Not in source.' }],
            summary: 'Claim unsupported.',
          });
        }
        if (userPrompt.startsWith('Extract ONLY')) {
          return JSON.stringify({ field: 'x', content: 'x', evidence: [] });
        }
        return JSON.stringify({
          objective: 'Study solar cells.',
          methodology: '12-month test.',
          findings: ['Achieved 99% efficiency.'],
          limitations: [{ text: 'Not stated', sourceType: 'author_stated' }],
          takeaways: ['Solar cells improved.'],
          evidence: [
            {
              field: 'findings',
              claim: 'Achieved 99% efficiency.',
              section: 'Results',
              page: 1,
              quote: 'This completely fabricated quotation does not exist in the paper.',
              verificationStatus: 'pending',
            },
          ],
        });
      },
    };

    const result = await generateVerifiedSummary({
      fieldContexts,
      pages,
      llmProvider: stubbornMockLlm,
      maxCorrectionRetries: 3,
    });

    assert.equal(result.validationStatus, 'needs_review');
    assert.equal(result.needsReview, true);
    assert.equal(result.attempts, 4); // 1 initial + 3 correction retries
    assert.ok(result.warnings.length > 0);
  });

  it('runs end-to-end verification on a real multi-page sample PDF file', async () => {
    assert.equal(fs.existsSync(SAMPLE_PDF_PATH), true, 'Sample PDF fixture must exist');

    // 1. Validate PDF magic bytes and SHA-256 hash
    const pdfBuffer = fs.readFileSync(SAMPLE_PDF_PATH);
    assert.equal(pdfBuffer.slice(0, 5).toString('ascii'), '%PDF-');
    const fileHash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
    assert.equal(fileHash.length, 64);

    // 2. Extract actual text per page from the real PDF fixture
    const extractedJson = execFileSync(
      'python3',
      [
        '-c',
        `import json, sys; from pypdf import PdfReader; r = PdfReader(sys.argv[1]); print(json.dumps([{"pageNumber": i+1, "text": p.extract_text() or ""} for i, p in enumerate(r.pages)]))`,
        SAMPLE_PDF_PATH,
      ],
      { encoding: 'utf8' }
    );
    const rawPages = JSON.parse(extractedJson);
    const pages = annotatePagesWithSections(rawPages);
    assert.equal(pages.length, 2);
    assert.equal(isLikelyScannedPdf(pages), false);

    // 3. Segment real PDF pages into chunks
    const chunks = segmentDocumentPages(pages, { targetMinTokens: 80, targetMaxTokens: 250 });
    assert.ok(chunks.length >= 2);

    // 4. Create deterministic embeddings & verify ownership-scoped retrieval
    const embeddedChunks = chunks.map((c, idx) => ({
      ...c,
      paperId: 'sample-pdf-001',
      userId: 'owner-user-1',
      embedding: [c.section === 'Results' ? 1 : 0.2, c.section === 'Limitations' ? 1 : 0.2, idx * 0.01],
    }));

    const retrievedResults = rankChunksByVector(embeddedChunks, [1, 0.1, 0], {
      paperId: 'sample-pdf-001',
      userId: 'owner-user-1',
      topK: 2,
    });
    assert.ok(retrievedResults.length >= 1);
    assert.equal(retrievedResults[0].section, 'Results');

    // 5. Run verified summarization on real extracted PDF text
    const fieldContexts = {
      objective: embeddedChunks.slice(0, 2),
      methodology: embeddedChunks,
      findings: retrievedResults,
      limitations: embeddedChunks.filter((c) => c.section === 'Limitations'),
      takeaways: embeddedChunks,
    };

    const e2eMockLlm = {
      provider: 'e2e-mock',
      model: 'mock-e2e',
      async generateJson({ userPrompt }) {
        if (userPrompt.includes('Audit each claim')) {
          return JSON.stringify({
            results: [
              { index: 0, classification: 'SUPPORTED', reason: 'Exact match on page 1.' },
              { index: 1, classification: 'SUPPORTED', reason: 'Exact match on page 2.' },
            ],
            summary: 'All claims match the PDF.',
          });
        }
        if (userPrompt.startsWith('Extract ONLY')) {
          return JSON.stringify({ field: 'ok', content: 'ok', evidence: [] });
        }
        return JSON.stringify({
          objective: 'Evaluate hybrid retrieval for reducing hallucinations in biomedical paper summarization.',
          methodology: 'Evaluated on n=250 open-access PubMed articles with domain expert scoring.',
          findings: ['Hybrid retrieval lowered unsupported claim rates from 24.5% to 4.1% (p < 0.001).'],
          limitations: [
            { text: 'The evaluation dataset included only English biomedical articles.', sourceType: 'author_stated' },
          ],
          takeaways: [
            'Hybrid retrieval significantly reduces unsupported claims in biomedical summaries.',
            'Evaluation was grounded on n=250 PubMed articles.',
            'Cross-lingual and non-biomedical domains require further study.',
          ],
          evidence: [
            {
              field: 'methodology',
              claim: 'The study evaluated n=250 open-access PubMed articles.',
              section: 'Methodology',
              page: 1,
              quote: 'We evaluated n=250 open-access PubMed articles using dual-stage verification.',
              verificationStatus: 'pending',
            },
            {
              field: 'findings',
              claim: 'Unsupported claim rates dropped from 24.5% to 4.1% (p < 0.001).',
              section: 'Results',
              page: 2,
              quote: 'Hybrid retrieval lowered unsupported claim rates from 24.5% to 4.1% (p < 0.001).',
              verificationStatus: 'pending',
            },
          ],
        });
      },
    };

    const summary = await generateVerifiedSummary({
      fieldContexts,
      pages,
      llmProvider: e2eMockLlm,
    });

    assert.equal(summary.validationStatus, 'verified');
    assert.equal(summary.needsReview, false);
    assert.equal(summary.evidence.length, 2);
    assert.equal(summary.evidence[0].matchedPage, 1);
    assert.equal(summary.evidence[1].matchedPage, 2);
  });
});
