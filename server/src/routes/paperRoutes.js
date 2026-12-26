import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { pdfUpload } from '../middleware/upload.js';
import {
  uploadPaper,
  importPaperFromUrl,
  listPapers,
  getPaperById,
  streamPaperFile,
  triggerProcessPaper,
  getPaperStatus,
  deletePaper,
} from '../controllers/paperController.js';

const router = Router();

router.use(requireAuth);

router.post('/upload', pdfUpload.single('file'), uploadPaper);
router.post('/import-url', importPaperFromUrl);
router.get('/', listPapers);
router.get('/:id', getPaperById);
router.get('/:id/file', streamPaperFile);
router.get('/:id/status', getPaperStatus);
router.post('/:id/process', triggerProcessPaper);
router.delete('/:id', deletePaper);

export default router;
