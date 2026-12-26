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
  return avgCharsPerPage < 40;
}
