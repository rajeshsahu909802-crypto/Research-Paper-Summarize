export const PAPER_STATUSES = Object.freeze({
  UPLOADED: 'Uploaded',
  EXTRACTING_TEXT: 'Extracting text',
  SEGMENTING_DOCUMENT: 'Segmenting document',
  GENERATING_EMBEDDINGS: 'Generating embeddings',
  RETRIEVING_CONTENT: 'Retrieving relevant content',
  GENERATING_SUMMARY: 'Generating summary',
  VALIDATING_EVIDENCE: 'Validating evidence',
  COMPLETED: 'Completed',
  NEEDS_HUMAN_REVIEW: 'Needs human review',
  FAILED: 'Failed',
});

export const PAPER_STATUS_LIST = Object.values(PAPER_STATUSES);

export const ACTIVE_PROCESSING_STATUSES = [
  PAPER_STATUSES.EXTRACTING_TEXT,
  PAPER_STATUSES.SEGMENTING_DOCUMENT,
  PAPER_STATUSES.GENERATING_EMBEDDINGS,
  PAPER_STATUSES.RETRIEVING_CONTENT,
  PAPER_STATUSES.GENERATING_SUMMARY,
  PAPER_STATUSES.VALIDATING_EVIDENCE,
];

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export class ConfigurationError extends AppError {
  constructor(message, missingKeys = []) {
    super(message, 503, 'CONFIGURATION_ERROR', { missingKeys });
    this.name = 'ConfigurationError';
  }
}
