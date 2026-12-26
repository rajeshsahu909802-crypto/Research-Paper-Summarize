import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError, ConfigurationError } from '../utils/errors.js';

export function signToken(userId) {
  if (!env.jwtSecret) {
    throw new ConfigurationError('JWT_SECRET is not configured on the server.', ['JWT_SECRET']);
  }
  return jwt.sign({ sub: userId.toString() }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export function verifyToken(token) {
  if (!env.jwtSecret) {
    throw new ConfigurationError('JWT_SECRET is not configured on the server.', ['JWT_SECRET']);
  }
  return jwt.verify(token, env.jwtSecret);
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = '';

    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.query && typeof req.query.token === 'string' && req.path.endsWith('/file')) {
      // Allow short-lived token query param only for authenticated PDF iframe streaming
      token = req.query.token.trim();
    }

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401, 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      return next(new AppError('Invalid or expired session token. Please log in again.', 401, 'INVALID_TOKEN'));
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new AppError('User account no longer exists.', 401, 'USER_NOT_FOUND'));
    }

    req.user = user;
    req.userId = user._id.toString();
    return next();
  } catch (err) {
    return next(err);
  }
}
