import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export function ensureUploadDir() {
  if (!fs.existsSync(env.uploadDir)) {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, env.uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
    const safeExt = path.extname(file.originalname || '.pdf').toLowerCase() === '.pdf' ? '.pdf' : '.pdf';
    cb(null, `paper-${uniqueSuffix}${safeExt}`);
  },
});

function fileFilter(_req, file, cb) {
  const isPdfMime =
    file.mimetype === 'application/pdf' ||
    file.mimetype === 'application/x-pdf' ||
    file.mimetype === 'application/octet-stream';
  const hasPdfExt = path.extname(file.originalname || '').toLowerCase() === '.pdf';

  if (!isPdfMime || !hasPdfExt) {
    return cb(new AppError('Only valid PDF (.pdf) files are accepted.', 400, 'INVALID_FILE_TYPE'));
  }
  return cb(null, true);
}

export const pdfUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    files: 1,
  },
});

export function verifyPdfMagicBytes(filePath) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(5);
    const bytesRead = fs.readSync(fd, header, 0, 5, 0);
    if (bytesRead < 5) return false;
    return header.toString('ascii') === '%PDF-';
  } finally {
    fs.closeSync(fd);
  }
}

export function computeFileHash(filePath) {
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function computeBufferHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}
