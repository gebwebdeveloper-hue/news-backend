import crypto from 'crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import {
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendEmailVerificationOtp,
} from '../utils/email.js';

const router = express.Router();

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phone: user.phone || '',
    email: user.email,
    quizUnlockedStage: Number(user.quizUnlockedStage) || 1,
    hasActiveSubscription: user.hasActiveSubscription(),
    subscription: user.subscription,
  };
}

function isValidPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

async function issueEmailOtp(user) {
  const code = String(crypto.randomInt(100000, 1000000));
  user.emailOtpHash = hashCode(code);
  user.emailOtpExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();
  await sendEmailVerificationOtp({ to: user.email, name: user.name, code });
}

router.post('/register', async (req, res) => {
  try {
    const { firstName, lastName, phone, email, password } = req.body;
    const trimmedFirst = String(firstName || '').trim();
    const trimmedLast = String(lastName || '').trim();
    const trimmedPhone = String(phone || '').trim();

    if (!trimmedFirst || !trimmedLast || !trimmedPhone || !email || !password || password.length < 6) {
      return res.status(400).json({
        error: 'First name, last name, phone number, valid email, and password (min 6 chars) are required',
      });
    }
    if (!isValidPhone(trimmedPhone)) {
      return res.status(400).json({ error: 'Please enter a valid phone number (10-15 digits)' });
    }

    const fullName = `${trimmedFirst} ${trimmedLast}`.trim();
    const normalizedEmail = email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(password, 10);
    const existing = await User.findOne({ email: normalizedEmail });

    if (existing && existing.emailVerified !== false) {
      return res.status(409).json({ error: 'An account with this email already exists. Please login.' });
    }

    let user = existing;
    let statusCode = 200;
    if (!user) {
      statusCode = 201;
      user = new User({
        name: fullName,
        firstName: trimmedFirst,
        lastName: trimmedLast,
        phone: trimmedPhone,
        email: normalizedEmail,
        passwordHash,
        emailVerified: false,
      });
    } else {
      user.name = fullName;
      user.firstName = trimmedFirst;
      user.lastName = trimmedLast;
      user.phone = trimmedPhone;
      user.passwordHash = passwordHash;
      user.emailVerified = false;
    }

    await issueEmailOtp(user);

    return res.status(statusCode).json({
      requiresVerification: true,
      email: user.email,
      message: 'A 6-digit verification OTP has been sent to your email.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Sign in failed' });
  }
});

router.post('/verify-email', async (req, res) => {
  try {
    const normalizedEmail = String(req.body?.email || '').toLowerCase().trim();
    const code = String(req.body?.code || '').trim();
    if (!normalizedEmail || !code) {
      return res.status(400).json({ error: 'Email and 6-digit verification OTP are required' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }
    if (user.emailVerified !== false) {
      const token = signToken(user._id);
      return res.json({ token, user: serializeUser(user) });
    }

    if (
      !user.emailOtpHash ||
      !user.emailOtpExpiresAt ||
      user.emailOtpHash !== hashCode(code) ||
      new Date(user.emailOtpExpiresAt) < new Date()
    ) {
      return res.status(400).json({ error: 'Invalid or expired verification OTP' });
    }

    user.emailVerified = true;
    user.emailOtpHash = null;
    user.emailOtpExpiresAt = null;
    await user.save();

    sendWelcomeEmail({ to: user.email, name: user.name }).catch(() => {});

    const token = signToken(user._id);
    return res.json({ token, user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Email verification failed' });
  }
});

router.post('/resend-otp', async (req, res) => {
  try {
    const normalizedEmail = String(req.body?.email || '').toLowerCase().trim();
    if (!normalizedEmail) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(404).json({ error: 'Account not found' });
    }
    if (user.emailVerified !== false) {
      return res.status(400).json({ error: 'Email is already verified. Please login.' });
    }

    await issueEmailOtp(user);

    return res.json({
      ok: true,
      message: 'A new 6-digit verification OTP has been sent to your email.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to resend OTP' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (!user.passwordHash) {
      return res.status(401).json({ error: 'This account uses Google Sign-In. Please continue with Google.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.emailVerified === false) {
      await issueEmailOtp(user);
      return res.status(403).json({
        error: 'Please verify your email via the 6-digit OTP sent to your inbox.',
        requiresVerification: true,
        email: user.email,
      });
    }

    const token = signToken(user._id);
    return res.json({ token, user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Login failed' });
  }
});

router.post('/google', async (req, res) => {
  try {
    const { credential, mode } = req.body;
    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required' });
    }

    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    if (!googleClientId) {
      return res.status(500).json({ error: 'Google OAuth is not configured on the server' });
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    const info = await verifyRes.json();
    if (!verifyRes.ok || info.aud !== googleClientId || info.email_verified !== 'true') {
      return res.status(401).json({ error: 'Invalid or unverified Google account' });
    }

    const email = info.email.toLowerCase().trim();
    let user = await User.findOne({ $or: [{ googleId: info.sub }, { email }] });
    if (mode === 'register' && user && user.emailVerified !== false) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please login instead.',
      });
    }
    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      user = await User.create({
        name: info.name || email.split('@')[0],
        firstName: info.given_name || '',
        lastName: info.family_name || '',
        email,
        googleId: info.sub,
        avatar: info.picture || null,
        emailVerified: true,
      });
    } else if (!user.googleId || user.emailVerified === false) {
      if (!user.googleId) user.googleId = info.sub;
      if (!user.avatar && info.picture) user.avatar = info.picture;
      if (!user.firstName && info.given_name) user.firstName = info.given_name;
      if (!user.lastName && info.family_name) user.lastName = info.family_name;
      user.emailVerified = true;
      user.emailOtpHash = null;
      user.emailOtpExpiresAt = null;
      await user.save();
    }

    if (isNewUser) {
      sendWelcomeEmail({ to: user.email, name: user.name }).catch(() => {});
    }

    const token = signToken(user._id);
    return res.json({ token, user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Google login failed' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const normalizedEmail = String(req.body?.email || '').toLowerCase().trim();
    if (!normalizedEmail) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (user) {
      const code = String(crypto.randomInt(100000, 1000000));
      user.resetCodeHash = crypto.createHash('sha256').update(code).digest('hex');
      user.resetCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();

      await sendPasswordResetEmail({ to: user.email, name: user.name, code });
    }

    return res.json({
      ok: true,
      message: 'If an account exists for this email, a 6-digit reset code has been sent.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to send reset code' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const normalizedEmail = String(req.body?.email || '').toLowerCase().trim();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!normalizedEmail || !code || newPassword.length < 6) {
      return res.status(400).json({
        error: 'Email, 6-digit reset code, and new password (min 6 chars) are required',
      });
    }

    const user = await User.findOne({ email: normalizedEmail });
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    if (
      !user ||
      !user.resetCodeHash ||
      !user.resetCodeExpiresAt ||
      user.resetCodeHash !== codeHash ||
      new Date(user.resetCodeExpiresAt) < new Date()
    ) {
      return res.status(400).json({ error: 'Invalid or expired reset code' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.resetCodeHash = null;
    user.resetCodeExpiresAt = null;
    await user.save();

    return res.json({ ok: true, message: 'Password updated successfully. Please sign in.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to reset password' });
  }
});

router.post('/phone', requireAuth, async (req, res) => {
  try {
    const trimmedPhone = String(req.body?.phone || '').trim();
    if (!isValidPhone(trimmedPhone)) {
      return res.status(400).json({ error: 'Please enter a valid phone number (10-15 digits)' });
    }
    req.user.phone = trimmedPhone;
    await req.user.save();
    return res.json({ user: serializeUser(req.user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to save phone number' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: serializeUser(req.user) });
});

export default router;
