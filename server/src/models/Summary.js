import mongoose from 'mongoose';

const evidenceItemSchema = new mongoose.Schema(
  {
    field: {
      type: String,
      enum: ['objective', 'methodology', 'findings', 'limitations', 'takeaways', 'general'],
      default: 'general',
    },
    claim: { type: String, required: true },
    section: { type: String, default: 'Unknown' },
    page: { type: Number, default: null },
    quote: { type: String, required: true },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'partial', 'unverified'],
      default: 'pending',
    },
    critiqueClassification: {
      type: String,
      enum: ['SUPPORTED', 'PARTIAL', 'UNSUPPORTED', 'DISTORTED', 'PENDING'],
      default: 'PENDING',
    },
    verificationNotes: { type: String, default: '' },
    matchedPage: { type: Number, default: null },
    numericCheckPassed: { type: Boolean, default: true },
  },
  { _id: false }
);

const limitationItemSchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    sourceType: {
      type: String,
      enum: ['author_stated', 'inferred'],
      default: 'author_stated',
    },
  },
  { _id: false }
);

const validationAttemptSchema = new mongoose.Schema(
  {
    attemptNumber: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    schemaValid: { type: Boolean, default: false },
    verifiedCount: { type: Number, default: 0 },
    unverifiedCount: { type: Number, default: 0 },
    errors: { type: [String], default: [] },
    critiqueSummary: { type: String, default: '' },
  },
  { _id: false }
);

const summarySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    paperId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Paper',
      required: true,
      unique: true,
      index: true,
    },
    fileHash: {
      type: String,
      index: true,
    },
    objective: {
      type: String,
      required: true,
    },
    methodology: {
      type: String,
      required: true,
    },
    findings: {
      type: [String],
      default: [],
    },
    limitations: {
      type: [limitationItemSchema],
      default: [],
    },
    takeaways: {
      type: [String],
      default: [],
    },
    evidence: {
      type: [evidenceItemSchema],
      default: [],
    },
    needsReview: {
      type: Boolean,
      default: false,
      index: true,
    },
    attempts: {
      type: Number,
      default: 1,
    },
    validationHistory: {
      type: [validationAttemptSchema],
      default: [],
    },
    warnings: {
      type: [String],
      default: [],
    },
    validationStatus: {
      type: String,
      enum: ['verified', 'needs_review', 'failed'],
      default: 'needs_review',
    },
    modelMetadata: {
      llmProvider: { type: String, default: '' },
      llmModel: { type: String, default: '' },
      embeddingModel: { type: String, default: '' },
    },
  },
  {
    timestamps: true,
  }
);

summarySchema.index({ userId: 1, createdAt: -1 });
summarySchema.index({ userId: 1, fileHash: 1 });

export const Summary = mongoose.model('Summary', summarySchema);
