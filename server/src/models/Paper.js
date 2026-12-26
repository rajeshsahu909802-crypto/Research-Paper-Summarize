import mongoose from 'mongoose';
import { PAPER_STATUSES, PAPER_STATUS_LIST } from '../utils/errors.js';

const pageTextSchema = new mongoose.Schema(
  {
    pageNumber: { type: Number, required: true },
    text: { type: String, required: true },
    sections: [{ type: String }],
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: PAPER_STATUS_LIST, required: true },
    message: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const paperSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    authors: {
      type: [String],
      default: [],
    },
    publicationInfo: {
      type: String,
      default: '',
    },
    abstract: {
      type: String,
      default: '',
    },
    sourceType: {
      type: String,
      enum: ['pdf_upload', 'url_pdf', 'url_html'],
      default: 'pdf_upload',
    },
    sourceUrl: {
      type: String,
      default: null,
    },
    originalFileName: {
      type: String,
      default: '',
    },
    filePath: {
      type: String,
      default: null,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    fileHash: {
      type: String,
      required: true,
      index: true,
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    pages: {
      type: [pageTextSchema],
      default: [],
      select: false,
    },
    isScannedPdf: {
      type: Boolean,
      default: false,
    },
    ocrUsed: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: PAPER_STATUS_LIST,
      default: PAPER_STATUSES.UPLOADED,
      index: true,
    },
    statusMessage: {
      type: String,
      default: 'Document uploaded and ready for processing.',
    },
    errorMessage: {
      type: String,
      default: null,
    },
    processingJobId: {
      type: String,
      default: null,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

paperSchema.index({ userId: 1, createdAt: -1 });
paperSchema.index({ userId: 1, status: 1 });
paperSchema.index({ userId: 1, fileHash: 1 });
paperSchema.index({ title: 'text' });

export const Paper = mongoose.model('Paper', paperSchema);
