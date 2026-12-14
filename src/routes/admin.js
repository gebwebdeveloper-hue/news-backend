import express from 'express';
import jwt from 'jsonwebtoken';
import cloudinary from '../config/cloudinary.js';
import User from '../models/User.js';
import Newspaper from '../models/Newspaper.js';
import Purchase from '../models/Purchase.js';
import AdvertiseInquiry from '../models/AdvertiseInquiry.js';
import WritingSubmission from '../models/WritingSubmission.js';
import SubscriptionConfig, { getSubscriptionPricing } from '../models/SubscriptionConfig.js';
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
    const [totalUsers, activeSubscribers, editions, users, purchases, pricing, inquiries] = await Promise.all([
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
        .select('name firstName lastName phone email subscription createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Purchase.find({ status: 'paid' })
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      getSubscriptionPricing(),
      AdvertiseInquiry.find({}).sort({ createdAt: -1 }).limit(100).lean(),
    ]);

    return res.json({
      stats: {
        totalUsers,
        activeSubscribers,
        totalEditions: editions.length,
        paidPurchases: purchases.length,
        totalInquiries: inquiries.length,
      },
      editions,
      users,
      purchases,
      pricing,
      inquiries,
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

router.put('/pricing', requireAdmin, async (req, res) => {
  try {
    const monthlyInr = Number(req.body?.monthlyInr);
    const quarterlyInr = Number(req.body?.quarterlyInr);
    const yearlyInr = Number(req.body?.yearlyInr);

    if (
      !Number.isFinite(monthlyInr) ||
      !Number.isFinite(quarterlyInr) ||
      !Number.isFinite(yearlyInr) ||
      monthlyInr < 1 ||
      quarterlyInr < 1 ||
      yearlyInr < 1
    ) {
      return res.status(400).json({ error: 'All subscription amounts must be valid numbers of at least ₹1.' });
    }

    const updated = await SubscriptionConfig.findOneAndUpdate(
      { key: 'default' },
      {
        key: 'default',
        monthlyInr: Math.round(monthlyInr * 100) / 100,
        quarterlyInr: Math.round(quarterlyInr * 100) / 100,
        yearlyInr: Math.round(yearlyInr * 100) / 100,
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    return res.json({
      ok: true,
      pricing: {
        monthlyInr: updated.monthlyInr,
        quarterlyInr: updated.quarterlyInr,
        yearlyInr: updated.yearlyInr,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update subscription pricing' });
  }
});

router.patch('/advertise/:id', requireAdmin, async (req, res) => {
  try {
    const status = String(req.body?.status || '').trim();
    if (!['new', 'contacted', 'closed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const updated = await AdvertiseInquiry.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ error: 'Inquiry not found' });
    }
    return res.json({ ok: true, inquiry: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update inquiry' });
  }
});

router.delete('/advertise/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await AdvertiseInquiry.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Inquiry not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete inquiry' });
  }
});

router.get('/crm', requireAdmin, async (_req, res) => {
  try {
    const now = new Date();
    const [users, purchaseAgg] = await Promise.all([
      User.find({})
        .select(
          'name firstName lastName phone email googleId emailVerified crmStatus crmNotes crmTags lastContactedAt subscription createdAt'
        )
        .sort({ createdAt: -1 })
        .lean(),
      Purchase.aggregate([
        { $match: { status: 'paid' } },
        {
          $group: {
            _id: '$userId',
            totalSpent: { $sum: '$amountInr' },
            orderCount: { $sum: 1 },
            lastPurchaseAt: { $max: '$createdAt' },
          },
        },
      ]),
    ]);

    const purchaseMap = new Map(
      purchaseAgg.map((row) => [
        String(row._id),
        {
          totalSpent: Number(row.totalSpent) || 0,
          orderCount: Number(row.orderCount) || 0,
          lastPurchaseAt: row.lastPurchaseAt || null,
        },
      ])
    );

    let withPhone = 0;
    let activeSubscribers = 0;
    let googleUsers = 0;
    let totalRevenue = 0;

    const contacts = users.map((u) => {
      const stats = purchaseMap.get(String(u._id)) || {
        totalSpent: 0,
        orderCount: 0,
        lastPurchaseAt: null,
      };
      const hasActiveSubscription = Boolean(
        u.subscription?.active &&
          u.subscription?.expiresAt &&
          new Date(u.subscription.expiresAt) > now
      );
      if (u.phone) withPhone += 1;
      if (hasActiveSubscription) activeSubscribers += 1;
      if (u.googleId) googleUsers += 1;
      totalRevenue += stats.totalSpent;

      return {
        _id: u._id,
        name: u.name,
        firstName: u.firstName || '',
        lastName: u.lastName || '',
        phone: u.phone || '',
        email: u.email,
        authMethod: u.googleId ? 'google' : 'email',
        emailVerified: u.emailVerified !== false,
        crmStatus: u.crmStatus || (hasActiveSubscription ? 'subscriber' : 'reader'),
        crmNotes: u.crmNotes || '',
        crmTags: Array.isArray(u.crmTags) ? u.crmTags : [],
        lastContactedAt: u.lastContactedAt || null,
        hasActiveSubscription,
        subscription: u.subscription || null,
        totalSpent: stats.totalSpent,
        orderCount: stats.orderCount,
        lastPurchaseAt: stats.lastPurchaseAt,
        createdAt: u.createdAt,
      };
    });

    return res.json({
      contacts,
      summary: {
        totalContacts: contacts.length,
        withPhone,
        activeSubscribers,
        googleUsers,
        totalRevenue,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load CRM database' });
  }
});

router.patch('/crm/:id', requireAdmin, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'Contact not found' });
    }

    const { firstName, lastName, phone, crmStatus, crmNotes, crmTags, lastContactedAt } =
      req.body || {};

    if (firstName !== undefined) user.firstName = String(firstName).trim();
    if (lastName !== undefined) user.lastName = String(lastName).trim();
    if (firstName !== undefined || lastName !== undefined) {
      const combined = `${user.firstName || ''} ${user.lastName || ''}`.trim();
      if (combined) user.name = combined;
    }

    if (phone !== undefined) {
      const trimmedPhone = String(phone).trim();
      if (trimmedPhone) {
        const digits = trimmedPhone.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 15) {
          return res.status(400).json({ error: 'Phone number must have 10 to 15 digits' });
        }
      }
      user.phone = trimmedPhone;
    }

    if (crmStatus !== undefined) {
      const validStatuses = ['lead', 'reader', 'subscriber', 'vip', 'inactive'];
      if (!validStatuses.includes(crmStatus)) {
        return res.status(400).json({ error: 'Invalid CRM status' });
      }
      user.crmStatus = crmStatus;
    }

    if (crmNotes !== undefined) {
      user.crmNotes = String(crmNotes).trim();
    }

    if (crmTags !== undefined) {
      const tags = Array.isArray(crmTags)
        ? crmTags.map((t) => String(t).trim()).filter(Boolean)
        : String(crmTags)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
      user.crmTags = Array.from(new Set(tags));
    }

    if (lastContactedAt !== undefined) {
      user.lastContactedAt = lastContactedAt ? new Date(lastContactedAt) : null;
    }

    await user.save();

    return res.json({
      ok: true,
      contact: {
        _id: user._id,
        name: user.name,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        phone: user.phone || '',
        email: user.email,
        crmStatus: user.crmStatus,
        crmNotes: user.crmNotes || '',
        crmTags: user.crmTags || [],
        lastContactedAt: user.lastContactedAt || null,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update contact' });
  }
});

router.get('/writings', requireAdmin, async (_req, res) => {
  try {
    const writings = await WritingSubmission.find({}).sort({ createdAt: -1 }).lean();
    return res.json({ writings });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load writing submissions' });
  }
});

router.patch('/writings/:id', requireAdmin, async (req, res) => {
  try {
    const status = String(req.body?.status || '').trim();
    if (!['new', 'reviewed', 'accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const updated = await WritingSubmission.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ error: 'Submission not found' });
    }
    return res.json({ ok: true, writing: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update submission' });
  }
});

router.delete('/writings/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await WritingSubmission.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Submission not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete submission' });
  }
});

export default router;
