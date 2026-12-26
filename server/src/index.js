import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { initializeQueue } from './jobs/paperQueue.js';
import { ensureUploadDir } from './middleware/upload.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

async function startServer() {
  try {
    if (!env.jwtSecret) {
      throw new Error('JWT_SECRET is required. Set JWT_SECRET in your .env file before starting the server.');
    }

    ensureUploadDir();
    await connectDatabase();
    await initializeQueue();

    const app = createApp();
    app.listen(env.port, () => {
      logger.info(`Research Paper Summarizer API running on port ${env.port}`, {
        env: env.nodeEnv,
        clientUrl: env.clientUrl,
        llmConfigured: Boolean(env.llmApiKey),
        embeddingConfigured: Boolean(env.embeddingApiKey),
      });
    });
  } catch (err) {
    logger.error('Failed to start server', { message: err.message });
    process.exit(1);
  }
}

startServer();
