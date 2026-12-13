import express from 'express';
import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import Newspaper from '../models/Newspaper.js';
import Purchase from '../models/Purchase.js';
import { getSubscriptionPricing } from '../models/SubscriptionConfig.js';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype !== 'application/pdf') {
      return cb(new Error('Only PDF files are allowed'));
    }
    return cb(null, true);
  },
});

function uploadBufferToCloudinary(buffer, date) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'lekhak-darpan/newspapers',
        public_id: `paper-${date}`,
        resource_type: 'raw',
        type: 'authenticated',
        overwrite: true,
        format: 'pdf',
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

router.get('/calendar', async (_req, res) => {
  try {
    const editions = await Newspaper.find({})
      .select('date year month day title createdAt')
      .sort({ date: -1 })
      .lean();

    return res.json({ editions });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load newspaper calendar' });
  }
});

router.get('/:date', optionalAuth, async (req, res) => {
  try {
    const { date } = req.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Date must be in YYYY-MM-DD format' });
    }

    const paper = await Newspaper.findOne({ date }).lean();
    if (!paper) {
      return res.status(404).json({ error: 'No newspaper edition found for this date' });
    }

    let unlocked = false;
    let accessReason = null;

    if (req.user) {
      if (req.user.hasActiveSubscription()) {
        unlocked = true;
        accessReason = 'subscription';
      } else {
        const singlePurchase = await Purchase.findOne({
          userId: req.user._id,
          newspaperDate: date,
          status: 'paid',
        }).lean();

        if (singlePurchase) {
          unlocked = true;
          accessReason = 'single_purchase';
        }
      }
    }

    if (!unlocked) {
      const pricing = await getSubscriptionPricing();
      return res.json({
        unlocked: false,
        date: paper.date,
        title: paper.title,
        pricing,
      });
    }

    if (accessReason === 'single_purchase') {
      const pricing = await getSubscriptionPricing();
      return res.json({
        unlocked: true,
        accessReason,
        firstPageOnly: true,
        date: paper.date,
        title: paper.title,
        pricing,
      });
    }

    return res.json({
      unlocked: true,
      accessReason,
      firstPageOnly: false,
      date: paper.date,
      title: paper.title,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load newspaper' });
  }
});

router.get('/:date/file', requireAuth, async (req, res) => {
  try {
    const { date } = req.params;
    const paper = await Newspaper.findOne({ date }).lean();
    if (!paper) {
      return res.status(404).json({ error: 'No edition found for this date' });
    }

    const hasSub = req.user.hasActiveSubscription();
    const hasSingle = hasSub
      ? false
      : Boolean(
          await Purchase.exists({
            userId: req.user._id,
            newspaperDate: date,
            status: 'paid',
          })
        );

    if (!hasSub && !hasSingle) {
      return res.status(403).json({ error: 'Subscription or preview purchase required' });
    }

    const expiresAt = Math.floor(Date.now() / 1000) + 300;
    const signedUrl = cloudinary.url(paper.cloudinaryPublicId, {
      resource_type: paper.cloudinaryResourceType || 'raw',
      type: paper.cloudinaryDeliveryType || 'authenticated',
      sign_url: true,
      expires_at: expiresAt,
      secure: true,
    });

    const upstream = await fetch(signedUrl);
    if (!upstream.ok) {
      return res.status(502).json({ error: 'Failed to fetch PDF file' });
    }

    const arrayBuf = await upstream.arrayBuffer();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    return res.send(Buffer.from(arrayBuf));
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to stream PDF' });
  }
});

router.post('/admin/upload', requireAdmin, upload.single('pdf'), async (req, res) => {
  try {
    const { date, title } = req.body;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'PDF file is required' });
    }

    const [year, month, day] = date.split('-').map(Number);
    const result = await uploadBufferToCloudinary(req.file.buffer, date);

    const paper = await Newspaper.findOneAndUpdate(
      { date },
      {
        date,
        year,
        month,
        day,
        title: (title || `Lekhak Darpan — ${date}`).trim(),
        cloudinaryPublicId: result.public_id,
        cloudinaryResourceType: result.resource_type || 'raw',
        cloudinaryDeliveryType: result.type || 'authenticated',
        fileSizeBytes: result.bytes || req.file.size,
      },
      { upsert: true, new: true }
    );

    return res.status(201).json({
      message: 'Newspaper PDF uploaded successfully',
      edition: {
        date: paper.date,
        year: paper.year,
        month: paper.month,
        day: paper.day,
        title: paper.title,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'PDF upload failed' });
  }
});

router.put('/admin/:date', requireAdmin, upload.single('pdf'), async (req, res) => {
  try {
    const { date } = req.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required' });
    }

    const existing = await Newspaper.findOne({ date });
    if (!existing) {
      return res.status(404).json({ error: 'Newspaper edition not found' });
    }

    const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (nextTitle) {
      existing.title = nextTitle;
    }

    if (req.file) {
      const result = await uploadBufferToCloudinary(req.file.buffer, date);
      existing.cloudinaryPublicId = result.public_id;
      existing.cloudinaryResourceType = result.resource_type || 'raw';
      existing.cloudinaryDeliveryType = result.type || 'authenticated';
      existing.fileSizeBytes = result.bytes || req.file.size;
    }

    await existing.save();

    return res.json({
      message: 'Newspaper edition updated successfully',
      edition: {
        date: existing.date,
        year: existing.year,
        month: existing.month,
        day: existing.day,
        title: existing.title,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update edition' });
  }
});

export default router;
