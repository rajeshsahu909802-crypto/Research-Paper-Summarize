import fs from 'fs';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { env } from '../../config/env.js';
import { AppError, ConfigurationError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const execFileAsync = promisify(execFile);

const SECTION_PATTERNS = [
  { name: 'Abstract', regex: /^(?:\d+\.?\s*)?abstract\b[:\s]*$/i },
  { name: 'Introduction', regex: /^(?:\d+\.?\s*|I\.?\s*)?introduction\b/i },
  { name: 'Related Work', regex: /^(?:\d+\.?\s*|II\.?\s*)?(related work|background|literature review)\b/i },
  { name: 'Methodology', regex: /^(?:\d+\.?\s*|III\.?\s*)?(methodology|methods|materials and methods|experimental setup|approach|proposed method|study design)\b/i },
  { name: 'Results', regex: /^(?:\d+\.?\s*|IV\.?\s*)?(results|findings|experimental results|evaluation|experiments)\b/i },
  { name: 'Discussion', regex: /^(?:\d+\.?\s*|V\.?\s*)?(discussion|analysis)\b/i },
  { name: 'Limitations', regex: /^(?:\d+\.?\s*|VI\.?\s*)?(limitations|threats to validity|limitations and future work)\b/i },
  { name: 'Conclusion', regex: /^(?:\d+\.?\s*|VII\.?\s*)?(conclusion|conclusions|concluding remarks|summary)\b/i },
  { name: 'References', regex: /^(?:\d+\.?\s*)?(references|bibliography|works cited)\b/i },
];

export function detectSectionHeading(line) {
  const trimmed = String(line || '').trim();
  if (!trimmed || trimmed.length > 90) return null;
  for (const pattern of SECTION_PATTERNS) {
    if (pattern.regex.test(trimmed)) {
      return pattern.name;
    }
  }
  return null;
}

export function extractMetadataFromText(pages, pdfInfo = {}, fallbackTitle = 'Untitled Research Paper') {
  const firstPageText = pages[0]?.text || '';
  const lines = firstPageText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const infoTitle = typeof pdfInfo?.Title === 'string' ? pdfInfo.Title.trim() : '';
  const detectedTitle =
    infoTitle && infoTitle.length > 4 && !/^untitled$/i.test(infoTitle)
      ? infoTitle
      : lines.find((l) => l.length > 10 && l.length < 220 && !/^arXiv:/i.test(l)) || fallbackTitle;

  const authors = [];
  if (typeof pdfInfo?.Author === 'string' && pdfInfo.Author.trim()) {
    authors.push(
      ...pdfInfo.Author.split(/,|;| and /i)
        .map((a) => a.trim())
        .filter(Boolean)
    );
  }

  const fullText = pages.map((p) => p.text).join('\n');
  let abstract = '';
  const abstractMatch = fullText.match(
    /(?:^|\n)\s*abstract\s*[:\n]+([\s\S]{40,2200}?)(?=\n\s*(?:\d+\.?\s*)?(?:introduction|keywords|index terms|1\.\s)|$)/i
  );
  if (abstractMatch) {
    abstract = abstractMatch[1].replace(/\s+/g, ' ').trim();
  }

  return {
    title: detectedTitle,
    authors,
    abstract,
  };
}

/**
 * Parses extracted page-by-page text into structured page objects with section tracking.
 */
export function annotatePagesWithSections(rawPages) {
  let currentSection = 'Header';
  return rawPages.map((pageObj, idx) => {
    const pageNumber = pageObj.pageNumber || idx + 1;
    const text = String(pageObj.text || '').replace(/\u0000/g, '').trim();
    const lines = text.split(/\r?\n/);
    const sectionsFound = new Set();

    for (const line of lines) {
      const heading = detectSectionHeading(line);
      if (heading) {
        currentSection = heading;
        sectionsFound.add(heading);
      }
    }

    if (sectionsFound.size === 0) {
      sectionsFound.add(currentSection);
    }

    return {
      pageNumber,
      text,
      sections: Array.from(sectionsFound),
    };
  });
}

export function isLikelyScannedPdf(pages) {
  if (!pages || pages.length === 0) return true;
  const totalChars = pages.reduce((acc, p) => acc + (p.text || '').replace(/\s+/g, '').length, 0);
  const avgCharsPerPage = totalChars / pages.length;
  // Research papers normally contain hundreds/thousands of non-whitespace chars per page.
  return avgCharsPerPage < 40;
}

async function runConfiguredOcr(filePath) {
  if (env.ocrProvider === 'none') {
    throw new ConfigurationError(
      'This PDF appears to be a scanned or image-only document with no extractable text layer. Configure OCR_PROVIDER (tesseract or external-api) in .env to process scanned PDFs.',
      ['OCR_PROVIDER']
    );
  }

  if (env.ocrProvider === 'tesseract') {
    try {
      const { stdout } = await execFileAsync('tesseract', [filePath, 'stdout'], {
        timeout: 120000,
        maxBuffer: 20 * 1024 * 1024,
      });
      if (!stdout || stdout.trim().length < 40) {
        throw new AppError('OCR completed but did not recover readable text from this PDF.', 422, 'OCR_EMPTY');
      }
      return [{ pageNumber: 1, text: stdout.trim() }];
    } catch (err) {
      throw new AppError(
        `Local Tesseract OCR failed: ${err.message}. Ensure tesseract is installed or configure OCR_PROVIDER=external-api.`,
        503,
        'OCR_FAILED'
      );
    }
  }

  if (env.ocrProvider === 'external-api') {
    if (!env.ocrApiUrl) {
      throw new ConfigurationError('OCR_API_URL is required when OCR_PROVIDER=external-api.', ['OCR_API_URL']);
    }
    const fileBuffer = fs.readFileSync(filePath);
    const response = await fetch(env.ocrApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/pdf',
        ...(env.ocrApiKey ? { Authorization: `Bearer ${env.ocrApiKey}` } : {}),
      },
      body: fileBuffer,
    });
    if (!response.ok) {
      throw new AppError(`External OCR service returned HTTP ${response.status}.`, 502, 'OCR_API_ERROR');
    }
    const data = await response.json();
    if (Array.isArray(data.pages) && data.pages.length > 0) {
      return data.pages.map((p, idx) => ({
        pageNumber: p.pageNumber || idx + 1,
        text: String(p.text || ''),
      }));
    }
    if (typeof data.text === 'string' && data.text.trim().length >= 40) {
      return [{ pageNumber: 1, text: data.text.trim() }];
    }
    throw new AppError('External OCR API returned empty text.', 422, 'OCR_EMPTY');
  }

  throw new ConfigurationError(`Unsupported OCR_PROVIDER: ${env.ocrProvider}`, ['OCR_PROVIDER']);
}

/**
 * Extracts text page-by-page from a PDF file using pdf-parse's pagerender hook.
 * Detects corrupted PDFs and scanned PDFs honestly.
 */
export async function extractPdfDocument(filePath, fallbackTitle = 'Untitled Research Paper') {
  if (!fs.existsSync(filePath)) {
    throw new AppError('Uploaded PDF file could not be found on disk.', 404, 'FILE_MISSING');
  }

  const dataBuffer = fs.readFileSync(filePath);
  if (dataBuffer.slice(0, 5).toString('ascii') !== '%PDF-') {
    throw new AppError('The uploaded file is not a valid PDF document (invalid header).', 400, 'CORRUPTED_PDF');
  }

  let pdfParse;
  try {
    const mod = await import('pdf-parse/lib/pdf-parse.js');
    pdfParse = mod.default || mod;
  } catch {
    const mod = await import('pdf-parse');
    pdfParse = mod.default || mod;
  }

  const rawPages = [];
  let currentPageIndex = 0;

  const options = {
    pagerender: async (pageData) => {
      currentPageIndex += 1;
      const textContent = await pageData.getTextContent({
        normalizeWhitespace: false,
        disableCombineTextItems: false,
      });

      let lastY = null;
      let pageText = '';
      for (const item of textContent.items) {
        const y = item.transform ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          pageText += '\n';
        } else if (pageText && !pageText.endsWith(' ') && !pageText.endsWith('\n')) {
          pageText += ' ';
        }
        pageText += item.str;
        lastY = y;
      }

      rawPages.push({
        pageNumber: currentPageIndex,
        text: pageText.trim(),
      });
      return pageText;
    },
  };

  let parsed;
  try {
    parsed = await pdfParse(dataBuffer, options);
  } catch (err) {
    logger.warn('PDF parse failed', { message: err.message });
    throw new AppError(
      'Unable to parse PDF file. The document may be encrypted, corrupted, or malformed.',
      422,
      'CORRUPTED_PDF'
    );
  }

  let pages = annotatePagesWithSections(rawPages);
  let isScanned = isLikelyScannedPdf(pages);
  let ocrUsed = false;

  if (isScanned) {
    logger.info('Detected scanned or image-only PDF; attempting configured OCR path');
    const ocrPages = await runConfiguredOcr(filePath);
    pages = annotatePagesWithSections(ocrPages);
    ocrUsed = true;
    isScanned = true;
  }

  const metadata = extractMetadataFromText(pages, parsed.info || {}, fallbackTitle);

  return {
    title: metadata.title,
    authors: metadata.authors,
    abstract: metadata.abstract,
    pageCount: pages.length || parsed.numpages || 0,
    pages,
    isScannedPdf: isScanned,
    ocrUsed,
  };
}
