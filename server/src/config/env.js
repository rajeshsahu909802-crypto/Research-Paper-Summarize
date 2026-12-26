import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first, fallback to root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  mongodbVectorIndex: process.env.MONGODB_VECTOR_INDEX || 'chunk_embedding_index',
  useAtlasVectorSearch: String(process.env.USE_ATLAS_VECTOR_SEARCH || 'true').toLowerCase() !== 'false',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || './uploads'),
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 25),
  urlFetchTimeoutMs: Number(process.env.URL_FETCH_TIMEOUT_MS || 20000),
  llmProvider: (process.env.LLM_PROVIDER || 'openai').toLowerCase(),
  llmApiKey: process.env.LLM_API_KEY || '',
  llmModel: process.env.LLM_MODEL || 'gpt-4o-mini',
  llmBaseUrl: process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
  embeddingProvider: (process.env.EMBEDDING_PROVIDER || 'openai').toLowerCase(),
  embeddingApiKey: process.env.EMBEDDING_API_KEY || process.env.LLM_API_KEY || '',
  embeddingModel: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
  embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS || 1536),
  embeddingBaseUrl: process.env.EMBEDDING_BASE_URL || 'https://api.openai.com/v1',
  ocrProvider: (process.env.OCR_PROVIDER || 'none').toLowerCase(),
  ocrApiUrl: process.env.OCR_API_URL || '',
  ocrApiKey: process.env.OCR_API_KEY || '',
  redisUrl: process.env.REDIS_URL || '',
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 120),
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
};

export function getSafeSystemConfigStatus(dbConnected = false, queueMode = 'in-memory') {
  return {
    database: {
      configured: Boolean(env.mongodbUri),
      connected: dbConnected,
      vectorSearchMode: env.useAtlasVectorSearch ? 'atlas_vector_search' : 'cosine_fallback',
      vectorIndexName: env.mongodbVectorIndex,
    },
    llm: {
      provider: env.llmProvider,
      model: env.llmModel,
      configured: Boolean(env.llmApiKey),
    },
    embeddings: {
      provider: env.embeddingProvider,
      model: env.embeddingModel,
      dimensions: env.embeddingDimensions,
      configured: Boolean(env.embeddingApiKey),
    },
    ocr: {
      provider: env.ocrProvider,
      configured: env.ocrProvider !== 'none' && (env.ocrProvider === 'tesseract' || Boolean(env.ocrApiUrl)),
    },
    queue: {
      redisConfigured: Boolean(env.redisUrl),
      activeMode: queueMode,
    },
    uploads: {
      maxFileSizeMb: env.maxFileSizeMb,
      urlImportEnabled: true,
    },
  };
}
