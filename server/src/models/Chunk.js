import mongoose from 'mongoose';

const chunkSchema = new mongoose.Schema(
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
      index: true,
    },
    chunkIndex: {
      type: Number,
      required: true,
    },
    section: {
      type: String,
      required: true,
      default: 'Body',
    },
    page: {
      type: Number,
      default: null,
    },
    tokenEstimate: {
      type: Number,
      default: 0,
    },
    text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

chunkSchema.index({ paperId: 1, userId: 1, chunkIndex: 1 });
chunkSchema.index({ paperId: 1, section: 1 });

export const Chunk = mongoose.model('Chunk', chunkSchema);
