import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { publicChat, askPaperChatbot } from '../controllers/chatController.js';

const router = Router();

router.post('/public', publicChat);
router.post('/ask', requireAuth, askPaperChatbot);

export default router;
