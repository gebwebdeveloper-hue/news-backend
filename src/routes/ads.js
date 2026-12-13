import express from 'express';
import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import AdBanner from '../models/AdBanner.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'));
    }
    return cb(null, true);
  },
});

function uploadAdImageToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'lekhak-darpan/ads',
        resource_type: 'image',
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

router.get('/', async (_req, res) => {
  try {
    const ads = await AdBanner.find({ active: true }).sort({ order: 1, createdAt: -1 }).lean();
    return res.json({ ads });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load ad banners' });
  }
});

router.get('/all', requireAdmin, async (_req, res) => {
  try {
    const ads = await AdBanner.find({}).sort({ order: 1, createdAt: -1 }).lean();
    return res.json({ ads });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load ad banners' });
  }
});

router.post('/upload-image', requireAdmin, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file' });
    }
    const result = await uploadAdImageToCloudinary(req.file.buffer);
    return res.json({ ok: true, imageUrl: result.secure_url });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to upload ad image' });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const imageUrl = String(req.body?.imageUrl || '').trim();
    if (!imageUrl) {
      return res.status(400).json({ error: 'Banner image is required' });
    }
    const ad = await AdBanner.create({
      title: String(req.body?.title || '').trim(),
      subtitle: String(req.body?.subtitle || '').trim(),
      imageUrl,
      linkUrl: String(req.body?.linkUrl || '').trim(),
      active: req.body?.active !== false,
      order: Number(req.body?.order) || 0,
    });
    return res.status(201).json({ ok: true, ad });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create ad banner' });
  }
});

router.patch('/:id', requireAdmin, async (req, res) => {
  try {
    const updates = {};
    if (req.body?.title !== undefined) updates.title = String(req.body.title).trim();
    if (req.body?.subtitle !== undefined) updates.subtitle = String(req.body.subtitle).trim();
    if (req.body?.imageUrl !== undefined) updates.imageUrl = String(req.body.imageUrl).trim();
    if (req.body?.linkUrl !== undefined) updates.linkUrl = String(req.body.linkUrl).trim();
    if (req.body?.active !== undefined) updates.active = Boolean(req.body.active);
    if (req.body?.order !== undefined) updates.order = Number(req.body.order) || 0;

    const ad = await AdBanner.findByIdAndUpdate(req.params.id, updates, { new: true }).lean();
    if (!ad) {
      return res.status(404).json({ error: 'Ad banner not found' });
    }
    return res.json({ ok: true, ad });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update ad banner' });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await AdBanner.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Ad banner not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete ad banner' });
  }
});

export default router;
