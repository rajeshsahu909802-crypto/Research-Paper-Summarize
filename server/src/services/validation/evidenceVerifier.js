/**
 * Strict JSON schema validation, quotation verification, and numeric preservation
 * checks for AI-generated research paper summaries.
 */

export function parseStrictJson(rawText) {
  if (typeof rawText === 'object' && rawText !== null) {
    return { ok: true, data: rawText };
  }
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Model returned an empty response instead of JSON.' };
  }

  let cleaned = rawText.trim();
  // Strip optional markdown code fences if a provider ignores response_format
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }

  try {
    const parsed = JSON.parse(cleaned);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Root JSON value must be an object.' };
    }
    return { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, error: `Invalid JSON syntax: ${err.message}` };
  }
}

export function validateSummarySchema(data) {
  const errors = [];

  if (!data || typeof data !== 'object') {
    return { valid: false, errors: ['Summary payload must be a JSON object.'] };
  }

  if (typeof data.objective !== 'string' || !data.objective.trim()) {
    errors.push('Field "objective" must be a non-empty string (or "Not stated").');
  }

  if (typeof data.methodology !== 'string' || !data.methodology.trim()) {
    errors.push('Field "methodology" must be a non-empty string (or "Not stated").');
  }

  if (!Array.isArray(data.findings) || data.findings.length === 0) {
    errors.push('Field "findings" must be a non-empty array of strings.');
  } else if (data.findings.some((f) => typeof f !== 'string' || !f.trim())) {
    errors.push('Every entry in "findings" must be a non-empty string.');
  }

  if (!Array.isArray(data.limitations) || data.limitations.length === 0) {
    errors.push('Field "limitations" must be a non-empty array (use ["Not stated"] if none are stated).');
  } else {
    data.limitations.forEach((item, idx) => {
      const isStr = typeof item === 'string' && item.trim().length > 0;
      const isObj =
        item &&
        typeof item === 'object' &&
        typeof item.text === 'string' &&
        item.text.trim().length > 0 &&
        ['author_stated', 'inferred'].includes(item.sourceType || 'author_stated');
      if (!isStr && !isObj) {
        errors.push(`limitations[${idx}] must be a non-empty string or { text, sourceType }.`);
      }
    });
  }

  if (!Array.isArray(data.takeaways) || data.takeaways.length < 1 || data.takeaways.length > 6) {
    errors.push('Field "takeaways" must be an array of 3-5 concise points (1-6 accepted).');
  } else if (data.takeaways.some((t) => typeof t !== 'string' || !t.trim())) {
    errors.push('Every entry in "takeaways" must be a non-empty string.');
  }

  if (!Array.isArray(data.evidence) || data.evidence.length === 0) {
    errors.push('Field "evidence" must be a non-empty array of supporting quotation objects.');
  } else {
    data.evidence.forEach((ev, idx) => {
      if (!ev || typeof ev !== 'object') {
        errors.push(`evidence[${idx}] must be an object.`);
        return;
      }
      if (typeof ev.claim !== 'string' || !ev.claim.trim()) {
        errors.push(`evidence[${idx}].claim must be a non-empty string.`);
      }
      if (typeof ev.quote !== 'string' || ev.quote.trim().length < 8) {
        errors.push(`evidence[${idx}].quote must be an exact quotation of at least 8 characters.`);
      }
      if (typeof ev.section !== 'string' || !ev.section.trim()) {
        errors.push(`evidence[${idx}].section must be a non-empty string.`);
      }
      if (ev.page !== null && ev.page !== undefined && (typeof ev.page !== 'number' || ev.page < 1)) {
        errors.push(`evidence[${idx}].page must be a positive integer or null.`);
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

export function normalizeForMatching(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^a-z0-9.%<>=+/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts quantitative tokens (numbers, percentages, p-values, sample sizes like n=120)
 * so we can verify numbers are never altered or fabricated.
 */
export function extractQuantitativeTokens(text) {
  const matches = String(text || '').match(
    /(?:p\s*[<=>]\s*0?\.\d+|\bn\s*=\s*\d[\d,]*|\d+(?:,\d{3})*(?:\.\d+)?\s*%|\d+(?:,\d{3})*(?:\.\d+)?)/gi
  );
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.replace(/\s+/g, '').toLowerCase()))];
}

function tokenOverlapRatio(quoteNorm, corpusNorm) {
  const qTokens = quoteNorm.split(' ').filter((t) => t.length > 2);
  if (qTokens.length === 0) return 0;
  const corpusSet = new Set(corpusNorm.split(' '));
  let matched = 0;
  for (const token of qTokens) {
    if (corpusSet.has(token)) matched += 1;
  }
  return matched / qTokens.length;
}

/**
 * Deterministically verifies every evidence entry against extracted PDF pages.
 * Never marks a quote verified just because the AI generated it.
 */
export function verifyEvidenceAgainstPages(evidenceList, pages) {
  const normalizedPages = (pages || []).map((p) => ({
    pageNumber: p.pageNumber,
    raw: String(p.text || ''),
    norm: normalizeForMatching(p.text || ''),
  }));
  const fullCorpusNorm = normalizedPages.map((p) => p.norm).join(' ');

  const verifiedEvidence = [];
  const errors = [];
  let verifiedCount = 0;
  let partialCount = 0;
  let unverifiedCount = 0;

  for (let i = 0; i < (evidenceList || []).length; i += 1) {
    const item = evidenceList[i];
    const quoteNorm = normalizeForMatching(item.quote);
    let matchedPage = null;
    let verificationStatus = 'unverified';
    let verificationNotes = '';

    if (quoteNorm.length >= 8) {
      // 1. Exact normalized substring check per page
      for (const p of normalizedPages) {
        if (p.norm.includes(quoteNorm)) {
          matchedPage = p.pageNumber;
          verificationStatus = 'verified';
          break;
        }
      }

      // 2. Cross-page boundary check (quote spans bottom of page N to top of page N+1)
      if (verificationStatus !== 'verified' && fullCorpusNorm.includes(quoteNorm)) {
        verificationStatus = 'verified';
        matchedPage = item.page || 1;
      }

      // 3. Partial match check (high token overlap with a single page, e.g. minor PDF hyphenation)
      if (verificationStatus !== 'verified') {
        let bestOverlap = 0;
        let bestPage = null;
        for (const p of normalizedPages) {
          const ratio = tokenOverlapRatio(quoteNorm, p.norm);
          if (ratio > bestOverlap) {
            bestOverlap = ratio;
            bestPage = p.pageNumber;
          }
        }
        if (bestOverlap >= 0.82) {
          verificationStatus = 'partial';
          matchedPage = bestPage;
          verificationNotes = 'Quotation closely matches source text but contains minor wording or formatting differences.';
        } else {
          verificationStatus = 'unverified';
          verificationNotes = 'Quotation could not be found in the extracted document text.';
        }
      }
    } else {
      verificationNotes = 'Quotation is too short to verify against source text.';
    }

    // 4. Strict quantitative preservation check: numbers in claim must appear in verified quote or source text
    const claimNums = extractQuantitativeTokens(item.claim);
    const quoteNums = new Set(extractQuantitativeTokens(item.quote));
    const missingNums = claimNums.filter((num) => {
      if (quoteNums.has(num)) return false;
      return !fullCorpusNorm.includes(num.replace(/,/g, ''));
    });

    const numericCheckPassed = missingNums.length === 0;
    if (!numericCheckPassed) {
      verificationStatus = 'unverified';
      verificationNotes = `Quantitative mismatch: values [${missingNums.join(', ')}] in claim were not found verbatim in source text.`;
    }

    if (verificationStatus === 'verified') {
      verifiedCount += 1;
    } else if (verificationStatus === 'partial') {
      partialCount += 1;
      errors.push(`Evidence[${i}] ("${item.claim.slice(0, 60)}...") only partially matches the PDF text; provide an exact verbatim quote.`);
    } else {
      unverifiedCount += 1;
      errors.push(
        `Evidence[${i}] ("${item.claim.slice(0, 60)}...") failed verification: ${verificationNotes}`
      );
    }

    verifiedEvidence.push({
      field: item.field || 'general',
      claim: item.claim,
      section: item.section || 'Unknown',
      page: matchedPage ?? item.page ?? null,
      matchedPage,
      quote: item.quote,
      verificationStatus,
      critiqueClassification: item.critiqueClassification || 'PENDING',
      verificationNotes,
      numericCheckPassed,
    });
  }

  return {
    evidence: verifiedEvidence,
    stats: {
      total: verifiedEvidence.length,
      verifiedCount,
      partialCount,
      unverifiedCount,
    },
    errors,
  };
}

export function normalizeLimitations(rawLimitations) {
  if (!Array.isArray(rawLimitations) || rawLimitations.length === 0) {
    return [{ text: 'Not stated', sourceType: 'author_stated' }];
  }
  return rawLimitations.map((item) => {
    if (typeof item === 'string') {
      const inferred = /^inferred\b/i.test(item.trim());
      return {
        text: item.replace(/^inferred\s*[:\-]\s*/i, '').trim(),
        sourceType: inferred ? 'inferred' : 'author_stated',
      };
    }
    return {
      text: String(item.text || 'Not stated').trim(),
      sourceType: item.sourceType === 'inferred' ? 'inferred' : 'author_stated',
    };
  });
}
