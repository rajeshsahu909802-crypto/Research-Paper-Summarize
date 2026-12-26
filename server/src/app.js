import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env, getSafeSystemConfigStatus } from './config/env.js';
import { isDatabaseConnected } from './config/db.js';
import { getQueueMode } from './jobs/paperQueue.js';
import { requireAuth } from './middleware/auth.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import paperRoutes from './routes/paperRoutes.js';
import summaryRoutes from './routes/summaryRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: env.clientUrl.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );

  app.use(
    rateLimit({
      windowMs: env.rateLimitWindowMs,
      max: env.rateLimitMaxRequests,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please slow down and try again shortly.',
        },
      },
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const dbOk = isDatabaseConnected();
    res.status(dbOk ? 200 : 503).json({
      success: dbOk,
      status: dbOk ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      queueMode: getQueueMode(),
    });
  });

  app.get('/api/system/status', requireAuth, (_req, res) => {
    res.json({
      success: true,
      data: getSafeSystemConfigStatus(isDatabaseConnected(), getQueueMode()),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/papers', paperRoutes);
  app.use('/api/summaries', summaryRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/chat', chatRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
