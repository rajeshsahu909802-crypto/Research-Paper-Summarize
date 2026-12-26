import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getSummary,
  regenerateSummary,
  exportSummary,
} from '../controllers/summaryController.js';

const router = Router();

router.use(requireAuth);

router.get('/:paperId', getSummary);
router.post('/:paperId/regenerate', regenerateSummary);
router.get('/:paperId/export', exportSummary);

export default router;
