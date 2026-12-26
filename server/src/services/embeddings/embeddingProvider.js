import { env } from '../../config/env.js';
import { AppError, ConfigurationError } from '../../utils/errors.js';

export function createEmbeddingProvider(customConfig = {}) {
  const provider = (customConfig.provider || env.embeddingProvider || 'openai').toLowerCase();
  const apiKey = customConfig.apiKey ?? env.embeddingApiKey;
  const model = customConfig.model || env.embeddingModel;
  const dimensions = Number(customConfig.dimensions || env.embeddingDimensions || 1536);
  const baseUrl = (customConfig.baseUrl || env.embeddingBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');

  function assertConfigured() {
    if (!apiKey) {
      throw new ConfigurationError(
        `Embedding provider "${provider}" is not configured. Set EMBEDDING_API_KEY and EMBEDDING_MODEL in your server .env file.`,
        ['EMBEDDING_API_KEY', 'EMBEDDING_MODEL']
      );
    }
  }

  async function embedTexts(texts) {
    assertConfigured();
    if (!Array.isArray(texts) || texts.length === 0) return [];

    if (provider === 'openai' || provider === 'openai-compatible') {
      const results = [];
      const batchSize = 32;

      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize);
        const response = await fetch(`${baseUrl}/embeddings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            input: batch,
          }),
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new AppError(
            `Embedding API failed (HTTP ${response.status}): ${errBody.slice(0, 240)}`,
            502,
            'EMBEDDING_PROVIDER_ERROR'
          );
        }

        const data = await response.json();
        const ordered = (data.data || []).sort((a, b) => a.index - b.index);
        for (const item of ordered) {
          if (!Array.isArray(item.embedding) || item.embedding.length === 0) {
            throw new AppError('Embedding provider returned an invalid vector.', 502, 'INVALID_EMBEDDING');
          }
          results.push(item.embedding);
        }
      }

      return results;
    }

    if (provider === 'gemini') {
      const geminiBase = customConfig.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
      const results = [];

      for (const text of texts) {
        const url = `${geminiBase.replace(/\/$/, '')}/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: `models/${model}`,
            content: { parts: [{ text }] },
          }),
        });

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new AppError(
            `Gemini Embedding API failed (HTTP ${response.status}): ${errBody.slice(0, 240)}`,
            502,
            'EMBEDDING_PROVIDER_ERROR'
          );
        }

        const data = await response.json();
        const values = data?.embedding?.values;
        if (!Array.isArray(values) || values.length === 0) {
          throw new AppError('Gemini Embedding API returned an invalid vector.', 502, 'INVALID_EMBEDDING');
        }
        results.push(values);
      }

      return results;
    }

    throw new ConfigurationError(
      `Unsupported EMBEDDING_PROVIDER "${provider}". Use openai, gemini, or openai-compatible.`,
      ['EMBEDDING_PROVIDER']
    );
  }

  async function embedQuery(queryText) {
    const vectors = await embedTexts([queryText]);
    return vectors[0];
  }

  return {
    provider,
    model,
    dimensions,
    embedTexts,
    embedQuery,
  };
}
