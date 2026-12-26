const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'token',
  'authorization',
  'apiKey',
  'llmApiKey',
  'embeddingApiKey',
  'jwtSecret',
  'rawText',
]);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  if (Array.isArray(meta)) return meta.map(sanitizeMeta);
  const clean = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key) || /secret|key|password|token/i.test(key)) {
      clean[key] = '[REDACTED]';
    } else if (typeof value === 'string' && value.length > 500) {
      clean[key] = `${value.slice(0, 500)}...[truncated]`;
    } else if (value && typeof value === 'object') {
      clean[key] = sanitizeMeta(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

function format(level, message, meta) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  return JSON.stringify(entry);
}

export const logger = {
  info(message, meta) {
    console.log(format('INFO', message, meta));
  },
  warn(message, meta) {
    console.warn(format('WARN', message, meta));
  },
  error(message, meta) {
    console.error(format('ERROR', message, meta));
  },
};
