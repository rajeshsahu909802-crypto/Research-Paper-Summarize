import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import { validateEmail, validateName, validatePassword } from '../utils/validators.js';

const BCRYPT_ROUNDS = 12;

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    if (!validateName(name)) {
      throw new AppError('Name must be between 2 and 80 characters.', 400, 'INVALID_NAME');
    }
    if (!validateEmail(email)) {
      throw new AppError('Please provide a valid email address.', 400, 'INVALID_EMAIL');
    }
    const pwCheck = validatePassword(password);
    if (!pwCheck.valid) {
      throw new AppError(pwCheck.reason, 400, 'INVALID_PASSWORD');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
    });

    const token = signToken(user._id);
    res.status(201).json({
      success: true,
      data: {
        token,
        user: user.toSafeJSON(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!validateEmail(email) || typeof password !== 'string' || !password) {
      throw new AppError('Valid email and password are required.', 400, 'INVALID_CREDENTIALS');
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken(user._id);
    res.json({
      success: true,
      data: {
        token,
        user: user.toSafeJSON(),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({
    success: true,
    data: {
      user: req.user.toSafeJSON(),
    },
  });
}

export async function updateProfile(req, res, next) {
  try {
    const { name, email } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (!validateName(name)) {
        throw new AppError('Name must be between 2 and 80 characters.', 400, 'INVALID_NAME');
      }
      updates.name = name.trim();
    }

    if (email !== undefined) {
      if (!validateEmail(email)) {
        throw new AppError('Please provide a valid email address.', 400, 'INVALID_EMAIL');
      }
      const normalized = email.trim().toLowerCase();
      const conflict = await User.findOne({ email: normalized, _id: { $ne: req.userId } });
      if (conflict) {
        throw new AppError('That email address is already in use.', 409, 'EMAIL_EXISTS');
      }
      updates.email = normalized;
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError('Provide at least name or email to update.', 400, 'NO_UPDATES');
    }

    const updated = await User.findByIdAndUpdate(req.userId, { $set: updates }, { new: true });
    res.json({
      success: true,
      data: { user: updated.toSafeJSON() },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      throw new AppError('Current password and new password are required.', 400, 'MISSING_PASSWORDS');
    }

    const pwCheck = validatePassword(newPassword);
    if (!pwCheck.valid) {
      throw new AppError(pwCheck.reason, 400, 'INVALID_PASSWORD');
    }

    const user = await User.findById(req.userId).select('+passwordHash');
    const validCurrent = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!validCurrent) {
      throw new AppError('Current password is incorrect.', 401, 'WRONG_PASSWORD');
    }

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await user.save();

    res.json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req, res) {
  res.json({
    success: true,
    message: 'Logged out successfully.',
  });
}
