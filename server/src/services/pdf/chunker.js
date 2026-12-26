import { detectSectionHeading } from './pdfTextUtils.js';

export function estimateTokens(text) {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.ceil(words * 1.33);
}

export function splitIntoSentences(text) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const parts = cleaned.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/);
  return parts.map((s) => s.trim()).filter(Boolean);
}

export function segmentDocumentPages(pages, { targetMinTokens = 500, targetMaxTokens = 800, overlapSentences = 2 } = {}) {
  if (!Array.isArray(pages) || pages.length === 0) return [];

  const blocks = [];
  let activeSection = 'Header';

  for (const page of pages) {
    const pageNumber = page.pageNumber || 1;
    const lines = String(page.text || '').split(/\r?\n/);
    let buffer = [];

    const flushBuffer = () => {
      const joined = buffer.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) {
        blocks.push({ section: activeSection, page: pageNumber, text: joined });
      }
      buffer = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushBuffer();
        continue;
      }
      const heading = detectSectionHeading(line);
      if (heading) {
        flushBuffer();
        activeSection = heading;
        buffer.push(line);
      } else {
        buffer.push(line);
      }
    }
    flushBuffer();
  }

  const chunks = [];
  let currentSentences = [];
  let currentTokens = 0;
  let currentSection = blocks[0]?.section || 'Body';
  let currentPage = blocks[0]?.page || 1;

  const pushChunk = () => {
    const text = currentSentences.join(' ').trim();
    if (!text) return;
    chunks.push({
      chunkIndex: chunks.length,
      section: currentSection,
      page: currentPage,
      tokenEstimate: estimateTokens(text),
      text,
    });
  };

  for (const block of blocks) {
    const sentences = splitIntoSentences(block.text);
    const sectionChanged = block.section !== currentSection;

    if (sectionChanged && currentSentences.length > 0) {
      pushChunk();
      currentSentences = [];
      currentTokens = 0;
      currentSection = block.section;
      currentPage = block.page;
    }

    if (currentSentences.length === 0) {
      currentSection = block.section;
      currentPage = block.page;
    }

    for (const sentence of sentences) {
      const sentenceTokens = estimateTokens(sentence);

      if (currentTokens + sentenceTokens > targetMaxTokens && currentTokens >= targetMinTokens * 0.45) {
        pushChunk();
        const overlap = currentSentences.slice(-overlapSentences);
        currentSentences = [...overlap, sentence];
        currentTokens = estimateTokens(currentSentences.join(' '));
        currentPage = block.page;
      } else {
        currentSentences.push(sentence);
        currentTokens += sentenceTokens;
      }
    }
  }

  if (currentSentences.length > 0) {
    pushChunk();
  }

  return chunks;
}
