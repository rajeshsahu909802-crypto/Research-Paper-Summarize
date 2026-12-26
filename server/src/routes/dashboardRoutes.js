import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  getDashboardStats,
  getRecentDashboardActivity,
} from '../controllers/dashboardController.js';

const router = Router();

router.use(requireAuth);

router.get('/stats', getDashboardStats);
router.get('/recent', getRecentDashboardActivity);

export default router;
