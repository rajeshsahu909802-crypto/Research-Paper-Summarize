export const PROCESSING_STAGES = [
  'Uploaded',
  'Extracting text',
  'Segmenting document',
  'Generating embeddings',
  'Retrieving relevant content',
  'Generating summary',
  'Validating evidence',
  'Completed',
];

export const ALL_PAPER_STATUSES = [
  ...PROCESSING_STAGES,
  'Needs human review',
  'Failed',
];

export function isProcessingStatus(status) {
  return [
    'Uploaded',
    'Extracting text',
    'Segmenting document',
    'Generating embeddings',
    'Retrieving relevant content',
    'Generating summary',
    'Validating evidence',
  ].includes(status);
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / 1024 ** i;
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
