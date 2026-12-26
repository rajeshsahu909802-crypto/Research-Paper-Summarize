import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import * as cheerio from 'cheerio';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { validatePaperUrl } from '../../utils/validators.js';
import { ensureUploadDir, computeBufferHash } from '../../middleware/upload.js';
import { annotatePagesWithSections } from '../pdf/pdfExtractor.js';

/**
 * Fetches a research paper from an external URL (direct PDF, arXiv link, or HTML paper page).
 * Enforces SSRF protection, size limits, and timeout.
 */
export async function fetchPaperFromUrl(rawUrl) {
  const check = validatePaperUrl(rawUrl);
  if (!check.valid) {
    throw new AppError(check.reason, 400, 'INVALID_URL');
  }

  const targetUrl = check.normalizedUrl;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.urlFetchTimeoutMs);

  let response;
  try {
    response = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'ResearchPaperSummarizerBot/1.0 (+https://research-paper-summarizer.local)',
        Accept: 'application/pdf,text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
      },
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new AppError('Timed out while downloading the research paper URL.', 504, 'URL_TIMEOUT');
    }
    throw new AppError(`Failed to fetch URL: ${err.message}`, 502, 'URL_FETCH_FAILED');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new AppError(
      `The remote URL returned HTTP ${response.status}. Verify the link is publicly accessible.`,
      422,
      'URL_HTTP_ERROR'
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const maxBytes = env.maxFileSizeMb * 1024 * 1024;
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    throw new AppError(
      `Remote file exceeds the ${env.maxFileSizeMb} MB size limit.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.length > maxBytes) {
    throw new AppError(
      `Remote file exceeds the ${env.maxFileSizeMb} MB size limit.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const isPdfByHeader = buffer.slice(0, 5).toString('ascii') === '%PDF-';
  const isPdfByMime = contentType.includes('application/pdf');

  if (isPdfByHeader || isPdfByMime) {
    if (!isPdfByHeader) {
      throw new AppError('URL declared PDF content type but did not return a valid PDF file.', 422, 'INVALID_REMOTE_PDF');
    }
    ensureUploadDir();
    const fileHash = computeBufferHash(buffer);
    const filename = `url-paper-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`;
    const filePath = path.join(env.uploadDir, filename);
    fs.writeFileSync(filePath, buffer);

    const urlPathName = new URL(targetUrl).pathname.split('/').filter(Boolean).pop() || 'remote-paper.pdf';
    const fallbackTitle = decodeURIComponent(urlPathName).replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ');

    return {
      sourceType: 'url_pdf',
      sourceUrl: targetUrl,
      originalFileName: urlPathName.endsWith('.pdf') ? urlPathName : `${urlPathName}.pdf`,
      filePath,
      fileSize: buffer.length,
      fileHash,
      fallbackTitle,
    };
  }

  if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml') || contentType.includes('text/plain')) {
    const html = buffer.toString('utf8');
    const extracted = extractHtmlResearchArticle(html, targetUrl);
    if (!extracted.pages.length || extracted.totalChars < 200) {
      throw new AppError(
        'Could not extract enough readable research text from this URL. If the paper is behind a paywall or login, download the PDF and upload it directly.',
        422,
        'URL_UNREADABLE'
      );
    }

    return {
      sourceType: 'url_html',
      sourceUrl: targetUrl,
      originalFileName: `${extracted.title.slice(0, 60)}.html`,
      filePath: null,
      fileSize: buffer.length,
      fileHash: computeBufferHash(buffer),
      fallbackTitle: extracted.title,
      preExtracted: extracted,
    };
  }

  throw new AppError(
    `Unsupported content type from URL (${contentType || 'unknown'}). Provide a direct PDF URL, arXiv link, or public research article webpage.`,
    415,
    'UNSUPPORTED_URL_CONTENT'
  );
}

export function extractHtmlResearchArticle(html, sourceUrl) {
  const $ = cheerio.load(html);

  $('script, style, nav, footer, header, aside, noscript, iframe, form').remove();

  const title =
    $('meta[name="citation_title"]').attr('content')?.trim() ||
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('h1').first().text().trim() ||
    $('title').text().trim() ||
    sourceUrl;

  const authors = [];
  $('meta[name="citation_author"], meta[name="author"]').each((_, el) => {
    const val = $(el).attr('content')?.trim();
    if (val) authors.push(val);
  });

  const abstract =
    $('meta[name="citation_abstract"]').attr('content')?.trim() ||
    $('meta[name="description"]').attr('content')?.trim() ||
    $('.abstract, #abstract, section.abstract').first().text().replace(/\s+/g, ' ').trim() ||
    '';

  const container = $('article, main, [role="main"], .article-body, #content').first();
  const root = container.length ? container : $('body');

  const lines = [];
  root.find('h1, h2, h3, h4, p, li, tr').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length > 2) lines.push(txt);
  });

  const fullText = lines.join('\n');
  // Partition HTML text into virtual ~3000-char pages so page references stay consistent
  const rawPages = [];
  const pageSize = 3000;
  for (let i = 0; i < fullText.length; i += pageSize) {
    rawPages.push({
      pageNumber: rawPages.length + 1,
      text: fullText.slice(i, i + pageSize),
    });
  }

  const pages = annotatePagesWithSections(rawPages);

  return {
    title,
    authors: [...new Set(authors)],
    abstract,
    pageCount: pages.length,
    pages,
    totalChars: fullText.length,
    isScannedPdf: false,
    ocrUsed: false,
  };
}
