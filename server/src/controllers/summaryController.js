import { Paper } from '../models/Paper.js';
import { Summary } from '../models/Summary.js';
import { AppError, ACTIVE_PROCESSING_STATUSES } from '../utils/errors.js';
import { isValidObjectId } from '../utils/validators.js';
import { enqueuePaperProcessing } from '../jobs/paperQueue.js';
import { buildMarkdownExport, streamSummaryPdf } from '../utils/exportSummary.js';

export async function getSummary(req, res, next) {
  try {
    const { paperId } = req.params;
    if (!isValidObjectId(paperId)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const [paper, summary] = await Promise.all([
      Paper.findOne({ _id: paperId, userId: req.userId }).select('+pages').lean(),
      Summary.findOne({ paperId, userId: req.userId }).lean(),
    ]);

    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    res.json({
      success: true,
      data: {
        paper,
        summary: summary || null,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function regenerateSummary(req, res, next) {
  try {
    const { paperId } = req.params;
    if (!isValidObjectId(paperId)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const paper = await Paper.findOne({ _id: paperId, userId: req.userId });
    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    if (ACTIVE_PROCESSING_STATUSES.includes(paper.status)) {
      return res.status(202).json({
        success: true,
        message: 'Paper is already actively processing.',
        data: { status: paper.status },
      });
    }

    const job = await enqueuePaperProcessing({
      paperId: paper._id,
      userId: req.userId,
      forceRegenerate: true,
    });

    paper.processingJobId = job.jobId;
    paper.errorMessage = null;
    await paper.save();

    return res.status(202).json({
      success: true,
      message: 'Summary regeneration queued.',
      data: { job },
    });
  } catch (err) {
    return next(err);
  }
}

export async function exportSummary(req, res, next) {
  try {
    const { paperId } = req.params;
    const format = String(req.query.format || 'markdown').toLowerCase();

    if (!isValidObjectId(paperId)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const [paper, summary] = await Promise.all([
      Paper.findOne({ _id: paperId, userId: req.userId }).lean(),
      Summary.findOne({ paperId, userId: req.userId }).lean(),
    ]);

    if (!paper || !summary) {
      throw new AppError('Completed summary not found for this paper.', 404, 'SUMMARY_NOT_FOUND');
    }

    const safeFileName = (paper.title || 'summary').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60);

    if (format === 'pdf') {
      return streamSummaryPdf(res, paper, summary);
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}_summary.json"`);
      return res.send(JSON.stringify({ paper: { title: paper.title, authors: paper.authors, sourceUrl: paper.sourceUrl }, summary }, null, 2));
    }

    const markdown = buildMarkdownExport(paper, summary);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}_summary.md"`);
    return res.send(markdown);
  } catch (err) {
    return next(err);
  }
}
