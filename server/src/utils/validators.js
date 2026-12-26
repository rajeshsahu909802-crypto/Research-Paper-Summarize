import net from 'net';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export function validateEmail(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim().toLowerCase());
}

export function validatePassword(password) {
  if (typeof password !== 'string') return { valid: false, reason: 'Password is required.' };
  if (password.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      reason: 'Password must contain at least one letter and one number.',
    };
  }
  return { valid: true };
}

export function validateName(name) {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  return trimmed.length >= 2 && trimmed.length <= 80;
}

export function isValidObjectId(id) {
  return typeof id === 'string' && OBJECT_ID_REGEX.test(id);
}

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 0) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

/**
 * Validates a user-submitted research paper URL and guards against SSRF
 * targeting localhost, loopback, or private network addresses.
 */
export function validatePaperUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, reason: 'A valid URL is required.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid URL format. Include http:// or https://.' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, reason: 'Only http:// and https:// URLs are supported.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return { valid: false, reason: 'Local and internal network URLs are not permitted.' };
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 && isPrivateIPv4(hostname)) {
    return { valid: false, reason: 'Private IP addresses are not permitted.' };
  }
  if (ipVersion === 6 && (hostname === '::1' || hostname.startsWith('fc') || hostname.startsWith('fd') || hostname.startsWith('fe80'))) {
    return { valid: false, reason: 'Private IPv6 addresses are not permitted.' };
  }

  return { valid: true, normalizedUrl: normalizeAcademicUrl(parsed.toString()) };
}

/**
 * Automatically converts common academic abstract URLs (like arXiv /abs/)
 * to direct PDF download URLs so full-paper extraction works seamlessly.
 */
export function normalizeAcademicUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    if (parsed.hostname.includes('arxiv.org') && parsed.pathname.startsWith('/abs/')) {
      const paperId = parsed.pathname.replace(/^\/abs\//, '').replace(/\/$/, '');
      return `https://arxiv.org/pdf/${paperId}.pdf`;
    }
    return parsed.toString();
  } catch {
    return urlString;
  }
}
