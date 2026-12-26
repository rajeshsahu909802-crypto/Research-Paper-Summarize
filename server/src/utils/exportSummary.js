import PDFDocument from 'pdfkit';

export function buildMarkdownExport(paper, summary) {
  const authors = paper.authors?.length ? paper.authors.join(', ') : 'Not stated';
  const authorLimitations = (summary.limitations || []).filter((l) => l.sourceType !== 'inferred');
  const inferredLimitations = (summary.limitations || []).filter((l) => l.sourceType === 'inferred');

  const lines = [
    `# ${paper.title}`,
    '',
    `- **Authors:** ${authors}`,
    ...(paper.sourceUrl ? [`- **Source URL:** ${paper.sourceUrl}`] : []),
    `- **Processing Status:** ${paper.status}`,
    `- **Validation Status:** ${summary.validationStatus}`,
    `- **Generated:** ${new Date(summary.updatedAt || Date.now()).toISOString()}`,
    '',
    '## 1. Objective',
    summary.objective || 'Not stated',
    '',
    '## 2. Methodology',
    summary.methodology || 'Not stated',
    '',
    '## 3. Findings',
    ...(summary.findings || ['Not stated']).map((f) => `- ${f}`),
    '',
    '## 4. Limitations',
    '### Explicitly Stated by Authors',
    ...(authorLimitations.length ? authorLimitations.map((l) => `- ${l.text}`) : ['- Not stated']),
    ...(inferredLimitations.length
      ? ['', '### Inferred Observations', ...inferredLimitations.map((l) => `- [Inferred] ${l.text}`)]
      : []),
    '',
    '## 5. Key Takeaways',
    ...(summary.takeaways || ['Not stated']).map((t, i) => `${i + 1}. ${t}`),
    '',
    '## Supporting Evidence & Verbatim Quotations',
    ...(summary.evidence || []).map(
      (ev, i) =>
        `${i + 1}. **Claim:** ${ev.claim}\n   - **Quote:** "${ev.quote}"\n   - **Section:** ${ev.section || 'Unknown'} | **Page:** ${ev.page ?? 'N/A'} | **Verification:** ${ev.verificationStatus}`
    ),
  ];

  return lines.join('\n');
}

export function streamSummaryPdf(res, paper, summary) {
  const safeName = (paper.title || 'research-summary').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}_summary.pdf"`);

  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  doc.pipe(res);

  doc.fillColor('#0F172A').fontSize(20).font('Helvetica-Bold').text(paper.title || 'Research Paper Summary');
  doc.moveDown(0.4);
  doc
    .fillColor('#475569')
    .fontSize(10)
    .font('Helvetica')
    .text(`Authors: ${paper.authors?.length ? paper.authors.join(', ') : 'Not stated'}`);
  if (paper.sourceUrl) {
    doc.text(`Source URL: ${paper.sourceUrl}`);
  }
  doc.text(`Status: ${paper.status} | Validation: ${summary.validationStatus}`);
  doc.moveDown(1);

  const section = (heading, bodyFn) => {
    doc.fillColor('#1E3A8A').fontSize(13).font('Helvetica-Bold').text(heading);
    doc.moveDown(0.25);
    doc.fillColor('#1E293B').fontSize(10.5).font('Helvetica');
    bodyFn();
    doc.moveDown(0.8);
  };

  section('1. Objective', () => doc.text(summary.objective || 'Not stated'));
  section('2. Methodology', () => doc.text(summary.methodology || 'Not stated'));
  section('3. Findings', () => {
    (summary.findings || ['Not stated']).forEach((f) => doc.text(`• ${f}`, { indent: 10 }));
  });
  section('4. Limitations', () => {
    const items = summary.limitations || [{ text: 'Not stated', sourceType: 'author_stated' }];
    items.forEach((l) => {
      const prefix = l.sourceType === 'inferred' ? '[Inferred] ' : '[Author-Stated] ';
      doc.text(`• ${prefix}${l.text}`, { indent: 10 });
    });
  });
  section('5. Key Takeaways', () => {
    (summary.takeaways || ['Not stated']).forEach((t, i) => doc.text(`${i + 1}. ${t}`, { indent: 10 }));
  });
  section('Supporting Evidence', () => {
    (summary.evidence || []).forEach((ev, i) => {
      doc.font('Helvetica-Bold').text(`${i + 1}. ${ev.claim}`);
      doc.font('Helvetica-Oblique').fillColor('#334155').text(`"${ev.quote}"`, { indent: 12 });
      doc
        .font('Helvetica')
        .fillColor('#64748B')
        .fontSize(9)
        .text(`Section: ${ev.section || 'Unknown'} | Page: ${ev.page ?? 'N/A'} | Status: ${ev.verificationStatus}`, {
          indent: 12,
        });
      doc.fontSize(10.5).fillColor('#1E293B').moveDown(0.4);
    });
  });

  doc.end();
}
