import fs from 'fs';
import path from 'path';
import { Paper } from '../models/Paper.js';
import { Chunk } from '../models/Chunk.js';
import { Summary } from '../models/Summary.js';
import { AppError, PAPER_STATUSES, ACTIVE_PROCESSING_STATUSES } from '../utils/errors.js';
import { isValidObjectId } from '../utils/validators.js';
import { verifyPdfMagicBytes, computeFileHash } from '../middleware/upload.js';
import { fetchPaperFromUrl } from '../services/url/urlPaperFetcher.js';
import { enqueuePaperProcessing } from '../jobs/paperQueue.js';

export async function uploadPaper(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('No PDF file was uploaded.', 400, 'MISSING_FILE');
    }

    const filePath = req.file.path;
    if (!verifyPdfMagicBytes(filePath)) {
      fs.unlinkSync(filePath);
      throw new AppError(
        'Uploaded file failed PDF header validation. Please upload a valid, non-corrupted PDF.',
        400,
        'CORRUPTED_PDF'
      );
    }

    const fileHash = computeFileHash(filePath);
    const titleFromBody = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const fallbackTitle = path.basename(req.file.originalname, '.pdf').replace(/[-_]+/g, ' ').trim();

    const paper = await Paper.create({
      userId: req.userId,
      title: titleFromBody || fallbackTitle || 'Untitled Research Paper',
      sourceType: 'pdf_upload',
      originalFileName: req.file.originalname,
      filePath,
      fileSize: req.file.size,
      fileHash,
      status: PAPER_STATUSES.UPLOADED,
      statusMessage: 'PDF uploaded and queued for text extraction.',
      statusHistory: [
        {
          status: PAPER_STATUSES.UPLOADED,
          message: 'PDF uploaded successfully.',
          timestamp: new Date(),
        },
      ],
    });

    const autoProcess = String(req.body?.autoProcess ?? 'true') !== 'false';
    let jobInfo = null;
    if (autoProcess) {
      jobInfo = await enqueuePaperProcessing({ paperId: paper._id, userId: req.userId });
      await Paper.findByIdAndUpdate(paper._id, { processingJobId: jobInfo.jobId });
    }

    res.status(201).json({
      success: true,
      data: {
        paper,
        job: jobInfo,
      },
    });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {
        // ignore cleanup error
      }
    }
    next(err);
  }
}

export async function importPaperFromUrl(req, res, next) {
  try {
    const { url, title, autoProcess = true } = req.body || {};
    const fetched = await fetchPaperFromUrl(url);

    const paper = await Paper.create({
      userId: req.userId,
      title: (typeof title === 'string' && title.trim()) || fetched.fallbackTitle || 'Imported Research Paper',
      authors: fetched.preExtracted?.authors || [],
      abstract: fetched.preExtracted?.abstract || '',
      sourceType: fetched.sourceType,
      sourceUrl: fetched.sourceUrl,
      originalFileName: fetched.originalFileName,
      filePath: fetched.filePath,
      fileSize: fetched.fileSize,
      fileHash: fetched.fileHash,
      pageCount: fetched.preExtracted?.pageCount || 0,
      pages: fetched.preExtracted?.pages || [],
      status: PAPER_STATUSES.UPLOADED,
      statusMessage: 'Paper imported from URL and queued for processing.',
      statusHistory: [
        {
          status: PAPER_STATUSES.UPLOADED,
          message: `Imported from URL (${fetched.sourceType}).`,
          timestamp: new Date(),
        },
      ],
    });

    let jobInfo = null;
    if (autoProcess) {
      jobInfo = await enqueuePaperProcessing({ paperId: paper._id, userId: req.userId });
      await Paper.findByIdAndUpdate(paper._id, { processingJobId: jobInfo.jobId });
    }

    res.status(201).json({
      success: true,
      data: {
        paper,
        job: jobInfo,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listPapers(req, res, next) {
  try {
    const { search, status, dateFrom, dateTo, page = 1, limit = 20 } = req.query;
    const query = { userId: req.userId };

    if (search && typeof search === 'string' && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.title = { $regex: escaped, $options: 'i' };
    }

    if (status && typeof status === 'string' && status !== 'all') {
      query.status = status;
    }

    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) query.createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [papers, total] = await Promise.all([
      Paper.find(query).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
      Paper.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: {
        papers,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPaperById(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const includePages = req.query.includePages === 'true';
    const query = Paper.findOne({ _id: id, userId: req.userId });
    if (includePages) query.select('+pages');

    const paper = await query.lean();
    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    res.json({
      success: true,
      data: { paper },
    });
  } catch (err) {
    next(err);
  }
}

export async function streamPaperFile(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const paper = await Paper.findOne({ _id: id, userId: req.userId }).lean();
    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    if (!paper.filePath || !fs.existsSync(paper.filePath)) {
      throw new AppError(
        'Original PDF file is not available for this paper (it may have been imported as an HTML webpage).',
        404,
        'PDF_NOT_AVAILABLE'
      );
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(paper.originalFileName || 'paper.pdf')}"`);
    fs.createReadStream(paper.filePath).pipe(res);
  } catch (err) {
    next(err);
  }
}

export async function triggerProcessPaper(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const paper = await Paper.findOne({ _id: id, userId: req.userId });
    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    if (ACTIVE_PROCESSING_STATUSES.includes(paper.status)) {
      return res.status(202).json({
        success: true,
        message: 'Paper is already being processed.',
        data: { status: paper.status, jobId: paper.processingJobId },
      });
    }

    const forceRegenerate = Boolean(req.body?.forceRegenerate);
    const jobInfo = await enqueuePaperProcessing({
      paperId: paper._id,
      userId: req.userId,
      forceRegenerate,
    });

    paper.processingJobId = jobInfo.jobId;
    paper.errorMessage = null;
    await paper.save();

    return res.status(202).json({
      success: true,
      message: 'Paper queued for processing.',
      data: { job: jobInfo, status: paper.status },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getPaperStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const paper = await Paper.findOne({ _id: id, userId: req.userId })
      .select('title status statusMessage errorMessage statusHistory pageCount sourceType updatedAt')
      .lean();

    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    res.json({
      success: true,
      data: paper,
    });
  } catch (err) {
    next(err);
  }
}

export async function deletePaper(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError('Invalid paper ID.', 400, 'INVALID_ID');
    }

    const paper = await Paper.findOne({ _id: id, userId: req.userId });
    if (!paper) {
      throw new AppError('Research paper not found.', 404, 'PAPER_NOT_FOUND');
    }

    await Promise.all([
      Chunk.deleteMany({ paperId: paper._id, userId: req.userId }),
      Summary.deleteMany({ paperId: paper._id, userId: req.userId }),
      Paper.deleteOne({ _id: paper._id, userId: req.userId }),
    ]);

    if (paper.filePath && fs.existsSync(paper.filePath)) {
      try {
        fs.unlinkSync(paper.filePath);
      } catch {
        // file already removed
      }
    }

    res.json({
      success: true,
      message: 'Paper, chunks, embeddings, summary, and stored PDF file deleted permanently.',
    });
  } catch (err) {
    next(err);
  }
}
