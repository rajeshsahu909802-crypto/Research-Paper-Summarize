import mongoose from 'mongoose';
import { Chunk } from '../../models/Chunk.js';
import { env } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import { FIELD_RETRIEVAL_QUERIES, cosineSimilarity, rankChunksByVector } from './vectorMath.js';

export { FIELD_RETRIEVAL_QUERIES, cosineSimilarity, rankChunksByVector };

export async function retrieveRelevantChunks({
  paperId,
  userId,
  queryEmbedding,
  topK = 5,
  useAtlas = env.useAtlasVectorSearch,
}) {
  const paperObjId = new mongoose.Types.ObjectId(paperId);
  const userObjId = new mongoose.Types.ObjectId(userId);

  if (useAtlas) {
    try {
      const pipeline = [
        {
          $vectorSearch: {
            index: env.mongodbVectorIndex,
            path: 'embedding',
            queryVector: queryEmbedding,
            numCandidates: Math.max(topK * 10, 50),
            limit: topK,
            filter: {
              paperId: paperObjId,
              userId: userObjId,
            },
          },
        },
        {
          $project: {
            _id: 0,
            chunkIndex: 1,
            section: 1,
            page: 1,
            text: 1,
            score: { $meta: 'vectorSearchScore' },
          },
        },
      ];

      const results = await Chunk.aggregate(pipeline);
      if (results.length > 0) {
        return { chunks: results, retrievalMode: 'atlas_vector_search' };
      }
    } catch (err) {
      logger.warn('Atlas $vectorSearch unavailable or index not ready; falling back to exact cosine similarity', {
        message: err.message,
      });
    }
  }

  const allPaperChunks = await Chunk.find({ paperId: paperObjId, userId: userObjId })
    .select('paperId userId chunkIndex section page text embedding')
    .lean();

  const ranked = rankChunksByVector(allPaperChunks, queryEmbedding, {
    paperId: paperObjId,
    userId: userObjId,
    topK,
  });

  return { chunks: ranked, retrievalMode: 'cosine_fallback' };
}

export async function retrieveFieldContexts({ paperId, userId, embeddingProvider, topK = 5 }) {
  const fieldNames = Object.keys(FIELD_RETRIEVAL_QUERIES);
  const queryTexts = fieldNames.map((f) => FIELD_RETRIEVAL_QUERIES[f]);
  const queryVectors = await embeddingProvider.embedTexts(queryTexts);

  const contexts = {};
  let retrievalMode = 'atlas_vector_search';

  for (let i = 0; i < fieldNames.length; i += 1) {
    const field = fieldNames[i];
    const { chunks, retrievalMode: mode } = await retrieveRelevantChunks({
      paperId,
      userId,
      queryEmbedding: queryVectors[i],
      topK,
    });
    contexts[field] = chunks;
    retrievalMode = mode;
  }

  return { contexts, retrievalMode };
}
