import { env } from '../../config/env.js';
import { AppError, ConfigurationError } from '../../utils/errors.js';

export function createLlmProvider(customConfig = {}) {
  const provider = (customConfig.provider || env.llmProvider || 'openai').toLowerCase();
  const apiKey = customConfig.apiKey ?? env.llmApiKey;
  const model = customConfig.model || env.llmModel;
  const baseUrl = (customConfig.baseUrl || env.llmBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');

  function assertConfigured() {
    if (!apiKey) {
      throw new ConfigurationError(
        `LLM provider "${provider}" is not configured. Set LLM_API_KEY and LLM_MODEL in your server .env file.`,
        ['LLM_API_KEY', 'LLM_MODEL']
      );
    }
  }

  async function generateJson({ systemPrompt, userPrompt, temperature = 0.1, maxTokens = 3000 }) {
    assertConfigured();

    if (provider === 'openai' || provider === 'openai-compatible') {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new AppError(
          `LLM API request failed (HTTP ${response.status}): ${errBody.slice(0, 240)}`,
          502,
          'LLM_PROVIDER_ERROR'
        );
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) {
        throw new AppError('LLM provider returned an empty response.', 502, 'LLM_EMPTY_RESPONSE');
      }
      return content;
    }

    if (provider === 'gemini') {
      const geminiBase = customConfig.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
      const url = `${geminiBase.replace(/\/$/, '')}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new AppError(
          `Gemini LLM API failed (HTTP ${response.status}): ${errBody.slice(0, 240)}`,
          502,
          'LLM_PROVIDER_ERROR'
        );
      }

      const data = await response.json();
      const content = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('');
      if (!content) {
        throw new AppError('Gemini LLM returned an empty response.', 502, 'LLM_EMPTY_RESPONSE');
      }
      return content;
    }

    if (provider === 'anthropic') {
      const anthropicBase = customConfig.baseUrl || 'https://api.anthropic.com/v1';
      const response = await fetch(`${anthropicBase.replace(/\/$/, '')}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          temperature,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new AppError(
          `Anthropic LLM API failed (HTTP ${response.status}): ${errBody.slice(0, 240)}`,
          502,
          'LLM_PROVIDER_ERROR'
        );
      }

      const data = await response.json();
      const content = data?.content?.map((c) => c.text).join('');
      if (!content) {
        throw new AppError('Anthropic LLM returned an empty response.', 502, 'LLM_EMPTY_RESPONSE');
      }
      return content;
    }

    throw new ConfigurationError(`Unsupported LLM_PROVIDER "${provider}". Use openai, gemini, anthropic, or openai-compatible.`, [
      'LLM_PROVIDER',
    ]);
  }

  return {
    provider,
    model,
    generateJson,
  };
}
