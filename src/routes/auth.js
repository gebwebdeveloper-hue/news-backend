import crypto from 'crypto';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { sendWelcomeEmail, sendPasswordResetEmail } from '../utils/email.js';

const router = express.Router();

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '30d' });
}

function serializeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    quizUnlockedStage: Number(user.quizUnlockedStage) || 1,
    hasActiveSubscription: user.hasActiveSubscription(),
    subscription: user.subscription,
  };
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ name: name.trim(), email: email.toLowerCase().trim(), passwordHash });
    const token = signToken(user._id);

    sendWelcomeEmail({ to: user.email, name: user.name }).catch(() => {});

    return res.status(201).json({ token, user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Registration failed' });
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

    const token = signToken(user._id);
    return res.json({ token, user: serializeUser(user) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Login failed' });
  }
});

router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body;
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
    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      user = await User.create({
        name: info.name || email.split('@')[0],
        email,
        googleId: info.sub,
        avatar: info.picture || null,
      });
    } else if (!user.googleId) {
      user.googleId = info.sub;
      if (!user.avatar && info.picture) user.avatar = info.picture;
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

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: serializeUser(req.user) });
});

export default router;
