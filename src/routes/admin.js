import express from 'express';
import jwt from 'jsonwebtoken';
import cloudinary from '../config/cloudinary.js';
import User from '../models/User.js';
import Newspaper from '../models/Newspaper.js';
import Purchase from '../models/Purchase.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const ADMIN_ACCOUNTS = [
  { email: 'kiransamanta88@gmail.com', password: 'Kiran123456?' },
  { email: 'lekhakdarpan@gmail.com', password: 'Lekhok@2025' },
  { email: 'Lekhakdarpan@gmail.com', password: 'Lekhakdarpan@00' },
];

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const normalizedEmail = String(email || '').toLowerCase().trim();
  const match = ADMIN_ACCOUNTS.find(
    (acc) => acc.email.toLowerCase() === normalizedEmail && acc.password === password
  );

  if (!match) {
    return res.status(401).json({ error: 'Invalid admin email or password' });
  }

  const token = jwt.sign(
    { role: 'admin', email: match.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );

  return res.json({
    token,
    admin: { email: match.email, role: 'admin' },
  });
});

router.get('/me', requireAdmin, (req, res) => {
  return res.json({ admin: req.admin });
});

router.get('/overview', requireAdmin, async (_req, res) => {
  try {
    const now = new Date();
    const [totalUsers, activeSubscribers, editions, users, purchases] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({
        'subscription.active': true,
        'subscription.expiresAt': { $gt: now },
      }),
      Newspaper.find({})
        .select('date year month day title createdAt')
        .sort({ date: -1 })
        .lean(),
      User.find({})
        .select('name email subscription createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Purchase.find({ status: 'paid' })
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
    ]);

    return res.json({
      stats: {
        totalUsers,
        activeSubscribers,
        totalEditions: editions.length,
        paidPurchases: purchases.length,
      },
      editions,
      users,
      purchases,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load admin overview' });
  }
});

router.delete('/newspapers/:date', requireAdmin, async (req, res) => {
  try {
    const { date } = req.params;
    const paper = await Newspaper.findOneAndDelete({ date });
    if (!paper) {
      return res.status(404).json({ error: 'Newspaper edition not found' });
    }

    if (paper.cloudinaryPublicId) {
      try {
        await cloudinary.uploader.destroy(paper.cloudinaryPublicId, {
          resource_type: paper.cloudinaryResourceType || 'raw',
          type: paper.cloudinaryDeliveryType || 'authenticated',
        });
      } catch {
        // Ignore Cloudinary cleanup failure so DB deletion still succeeds
      }
    }

    return res.json({ ok: true, message: `Deleted edition for ${date}` });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete edition' });
  }
});

export default router;
