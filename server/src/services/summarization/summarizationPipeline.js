import {
  parseStrictJson,
  validateSummarySchema,
  verifyEvidenceAgainstPages,
  normalizeLimitations,
} from '../validation/evidenceVerifier.js';

export const STRICT_EXTRACTOR_SYSTEM_PROMPT =
  "You are a meticulous research-paper analyst. Use only the provided document context. Never use outside knowledge. If the context does not state something, write 'Not stated'. Copy all numbers, units, sample sizes, and p-values exactly as written. Every factual claim must have a supporting evidence entry with an exact quotation and its section and page where available. Do not exaggerate or remove uncertainty expressed by the authors. Return only valid JSON matching the required schema.";

const CRITIQUE_SYSTEM_PROMPT =
  'You are a strict scientific fact-checker auditing an AI-generated research summary against source excerpts. For every evidence item, classify the claim as SUPPORTED, PARTIAL, UNSUPPORTED, or DISTORTED based ONLY on the provided source text. Return strictly valid JSON: {"results":[{"index":0,"classification":"SUPPORTED","reason":""}],"summary":""}.';

function formatContextChunks(chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) return '[No relevant excerpts retrieved]';
  return chunks
    .map(
      (c, i) =>
        `[Excerpt ${i + 1} | Section: ${c.section || 'Unknown'} | Page: ${c.page ?? 'N/A'}]\n${c.text}`
    )
    .join('\n\n');
}

function buildFieldExtractionPrompt(fieldName, instruction, chunks) {
  return `Extract ONLY the "${fieldName}" information from the following research paper excerpts.
${instruction}

Return strictly valid JSON with keys:
{
  "field": "${fieldName}",
  "content": ${fieldName === 'objective' || fieldName === 'methodology' ? '"string or Not stated"' : '["item 1", "item 2"]'},
  "evidence": [
    {
      "field": "${fieldName}",
      "claim": "exact factual claim",
      "section": "section name from excerpt header",
      "page": 1,
      "quote": "exact verbatim quotation copied character-for-character from the excerpt",
      "verificationStatus": "pending"
    }
  ]
}

DOCUMENT EXCERPTS:
${formatContextChunks(chunks)}`;
}

function buildSynthesisPrompt(fieldExtractions) {
  return `Combine these verified field extractions into one complete research paper summary JSON matching the exact required schema below.
Do NOT invent any new facts, statistics, sample sizes, citations, or limitations.
For "limitations", return objects with {"text": "...", "sourceType": "author_stated" | "inferred"}, or [{"text": "Not stated", "sourceType": "author_stated"}] if none are stated.
For "takeaways", provide 3 to 5 concise conclusions supported strictly by the objective, methodology, findings, and limitations below.

REQUIRED JSON SCHEMA:
{
  "objective": "",
  "methodology": "",
  "findings": [],
  "limitations": [{"text": "", "sourceType": "author_stated"}],
  "takeaways": [],
  "evidence": [
    {
      "field": "objective",
      "claim": "",
      "section": "",
      "page": null,
      "quote": "",
      "verificationStatus": "pending"
    }
  ]
}

FIELD EXTRACTIONS:
${JSON.stringify(fieldExtractions, null, 2)}`;
}

function buildRepairPrompt(previousJson, validationErrors, combinedContexts) {
  return `Your previous summary JSON failed automated verification. Fix ONLY the reported errors while returning the COMPLETE corrected JSON matching the exact schema.
Copy every quotation character-for-character from the DOCUMENT EXCERPTS below. Remove or rewrite any claim that cannot be directly supported by an exact verbatim quote. Preserve all numbers, percentages, sample sizes, and p-values exactly.

VALIDATION ERRORS TO FIX:
${validationErrors.map((e, i) => `${i + 1}. ${e}`).join('\n')}

PREVIOUS SUMMARY JSON:
${JSON.stringify(previousJson, null, 2)}

DOCUMENT EXCERPTS:
${combinedContexts}`;
}

/**
 * Runs the full field-specific extraction, evidence verification, AI critique,
 * and bounded self-correction loop (maximum 3 correction retries).
 */
export async function generateVerifiedSummary({
  fieldContexts,
  pages,
  llmProvider,
  maxCorrectionRetries = 3,
  onStageChange = async () => {},
}) {
  // Step 4: Field-specific AI extraction tasks
  await onStageChange('Generating summary', 'Running field-specific extraction for all 5 summary sections.');

  const fieldSpecs = [
    {
      name: 'objective',
      instruction: 'Identify the exact research problem, question, or objective addressed by the paper.',
    },
    {
      name: 'methodology',
      instruction: 'Describe the methods, datasets, participants, sample sizes, tools, models, or experiments used.',
    },
    {
      name: 'findings',
      instruction: 'List the major results, observations, statistics, metrics, and p-values verbatim.',
    },
    {
      name: 'limitations',
      instruction:
        'List limitations explicitly stated by the authors. If none are stated, return ["Not stated"]. Prefix any inferred methodological caveat with "Inferred: ".',
    },
    {
      name: 'takeaways',
      instruction: 'List 3-5 concise key conclusions directly supported by the paper.',
    },
  ];

  const fieldExtractions = {};
  for (const spec of fieldSpecs) {
    const rawFieldResp = await llmProvider.generateJson({
      systemPrompt: STRICT_EXTRACTOR_SYSTEM_PROMPT,
      userPrompt: buildFieldExtractionPrompt(spec.name, spec.instruction, fieldContexts[spec.name] || []),
      temperature: 0.1,
    });
    const parsedField = parseStrictJson(rawFieldResp);
    fieldExtractions[spec.name] = parsedField.ok ? parsedField.data : { field: spec.name, content: 'Not stated', evidence: [] };
  }

  // Synthesize combined schema JSON
  let rawCandidate = await llmProvider.generateJson({
    systemPrompt: STRICT_EXTRACTOR_SYSTEM_PROMPT,
    userPrompt: buildSynthesisPrompt(fieldExtractions),
    temperature: 0.1,
  });

  const combinedContextText = Object.entries(fieldContexts)
    .map(([field, chunks]) => `=== ${field.toUpperCase()} EXCERPTS ===\n${formatContextChunks(chunks)}`)
    .join('\n\n');

  const validationHistory = [];
  let finalCandidate = null;
  let finalVerifiedEvidence = [];
  let passedAllChecks = false;

  // Attempt 1 is initial generation; up to maxCorrectionRetries (3) repair attempts => max 4 total evaluations
  const totalEvaluations = 1 + maxCorrectionRetries;

  for (let attempt = 1; attempt <= totalEvaluations; attempt += 1) {
    await onStageChange(
      'Validating evidence',
      attempt === 1
        ? 'Validating JSON schema, verbatim quotations, and claim support.'
        : `Self-correction retry ${attempt - 1} of ${maxCorrectionRetries}: re-validating evidence.`
    );

    const parsed = parseStrictJson(rawCandidate);
    if (!parsed.ok) {
      const attemptErrors = [parsed.error];
      validationHistory.push({
        attemptNumber: attempt,
        schemaValid: false,
        verifiedCount: 0,
        unverifiedCount: 0,
        errors: attemptErrors,
        critiqueSummary: 'JSON parsing failed.',
      });

      if (attempt < totalEvaluations) {
        rawCandidate = await llmProvider.generateJson({
          systemPrompt: STRICT_EXTRACTOR_SYSTEM_PROMPT,
          userPrompt: buildRepairPrompt(rawCandidate, attemptErrors, combinedContextText),
          temperature: 0.05,
        });
        continue;
      }
      break;
    }

    const candidate = parsed.data;
    const schemaCheck = validateSummarySchema(candidate);

    // Deterministic quotation & numeric verification against actual extracted PDF pages
    const evidenceCheck = verifyEvidenceAgainstPages(candidate.evidence || [], pages);

    // AI critique comparing each claim against source text
    let critiqueErrors = [];
    let critiqueSummary = '';
    const enrichedEvidence = [...evidenceCheck.evidence];

    if (schemaCheck.valid && enrichedEvidence.length > 0) {
      try {
        const critiqueRaw = await llmProvider.generateJson({
          systemPrompt: CRITIQUE_SYSTEM_PROMPT,
          userPrompt: `Audit each claim and quote against the source excerpts.
CLAIMS & QUOTES:
${JSON.stringify(
  enrichedEvidence.map((ev, index) => ({
    index,
    claim: ev.claim,
    quote: ev.quote,
    deterministicStatus: ev.verificationStatus,
  })),
  null,
  2
)}

SOURCE EXCERPTS:
${combinedContextText}`,
          temperature: 0,
        });

        const critiqueParsed = parseStrictJson(critiqueRaw);
        if (critiqueParsed.ok && Array.isArray(critiqueParsed.data.results)) {
          critiqueSummary = critiqueParsed.data.summary || '';
          for (const item of critiqueParsed.data.results) {
            const target = enrichedEvidence[item.index];
            if (!target) continue;
            const cls = String(item.classification || 'UNSUPPORTED').toUpperCase();
            if (['SUPPORTED', 'PARTIAL', 'UNSUPPORTED', 'DISTORTED'].includes(cls)) {
              target.critiqueClassification = cls;
            }
            if (cls === 'UNSUPPORTED' || cls === 'DISTORTED') {
              target.verificationStatus = 'unverified';
              target.verificationNotes = item.reason || `AI critique classified claim as ${cls}.`;
              critiqueErrors.push(
                `Evidence[${item.index}] classified as ${cls}: ${item.reason || target.claim}`
              );
            } else if (cls === 'PARTIAL' && target.verificationStatus === 'verified') {
              target.verificationStatus = 'partial';
              target.verificationNotes = item.reason || 'AI critique marked claim as partially supported.';
              critiqueErrors.push(
                `Evidence[${item.index}] classified as PARTIAL: ${item.reason || target.claim}`
              );
            }
          }
        }
      } catch (err) {
        critiqueSummary = `AI critique step skipped due to provider error: ${err.message}`;
      }
    }

    const allErrors = [...schemaCheck.errors, ...evidenceCheck.errors, ...critiqueErrors];
    const verifiedCount = enrichedEvidence.filter((e) => e.verificationStatus === 'verified').length;
    const unverifiedCount = enrichedEvidence.filter((e) => e.verificationStatus !== 'verified').length;

    validationHistory.push({
      attemptNumber: attempt,
      schemaValid: schemaCheck.valid,
      verifiedCount,
      unverifiedCount,
      errors: allErrors,
      critiqueSummary,
    });

    finalCandidate = candidate;
    finalVerifiedEvidence = enrichedEvidence;

    if (schemaCheck.valid && allErrors.length === 0 && verifiedCount > 0) {
      passedAllChecks = true;
      break;
    }

    if (attempt < totalEvaluations) {
      rawCandidate = await llmProvider.generateJson({
        systemPrompt: STRICT_EXTRACTOR_SYSTEM_PROMPT,
        userPrompt: buildRepairPrompt(candidate, allErrors, combinedContextText),
        temperature: 0.05,
      });
    }
  }

  const warnings = [];
  if (!passedAllChecks) {
    warnings.push(
      `Summary did not pass full automated evidence verification after ${Math.min(
        validationHistory.length - 1,
        maxCorrectionRetries
      )} correction retries and has been flagged for human review.`
    );
    const lastAttempt = validationHistory[validationHistory.length - 1];
    if (lastAttempt?.errors?.length) {
      warnings.push(...lastAttempt.errors.slice(0, 6));
    }
  }

  const safeCandidate = finalCandidate || {
    objective: 'Not stated',
    methodology: 'Not stated',
    findings: ['Not stated'],
    limitations: [{ text: 'Not stated', sourceType: 'author_stated' }],
    takeaways: ['Unable to verify summary output. Manual review required.'],
  };

  return {
    objective: String(safeCandidate.objective || 'Not stated').trim(),
    methodology: String(safeCandidate.methodology || 'Not stated').trim(),
    findings: Array.isArray(safeCandidate.findings) && safeCandidate.findings.length
      ? safeCandidate.findings.map((f) => String(f).trim())
      : ['Not stated'],
    limitations: normalizeLimitations(safeCandidate.limitations),
    takeaways: Array.isArray(safeCandidate.takeaways) && safeCandidate.takeaways.length
      ? safeCandidate.takeaways.map((t) => String(t).trim()).slice(0, 5)
      : ['Not stated'],
    evidence: finalVerifiedEvidence,
    needsReview: !passedAllChecks,
    attempts: validationHistory.length,
    validationHistory,
    warnings,
    validationStatus: passedAllChecks ? 'verified' : 'needs_review',
  };
}
