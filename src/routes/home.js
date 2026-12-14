import express from 'express';
import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import HomeSettings from '../models/HomeSettings.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const DEFAULT_BG_URL = '/Vintage Library Bookshelf Background.png';

const DEFAULT_SLIDES = [
  {
    id: 1,
    bgImageUrl: DEFAULT_BG_URL,
    bn: {
      titleHighlight: 'সাহিত্যের',
      titleMain: 'এক অনন্ত যাত্রা...',
      subtitleLine1: 'লেখক দর্পণ—',
      subtitleLine2: 'সাহিত্যের প্রতি, সমাজের প্রতি',
      cta: 'পড়ুন আমাদের পত্রিকা',
    },
    en: {
      titleHighlight: 'An Endless',
      titleMain: 'Journey of Literature...',
      subtitleLine1: 'Lekhak Darpan —',
      subtitleLine2: 'For Literature, For Society',
      cta: 'Read Our Journal',
    },
  },
  {
    id: 2,
    bgImageUrl: DEFAULT_BG_URL,
    bn: {
      titleHighlight: 'সময়ের',
      titleMain: 'কথা ও ভাবনার দর্পণ...',
      subtitleLine1: 'গল্প, কবিতা ও প্রবন্ধ—',
      subtitleLine2: 'বাঙালির মননশীল পাঠশালা',
      cta: 'বিশেষ সংখ্যা পড়ুন',
    },
    en: {
      titleHighlight: 'Mirror of',
      titleMain: 'Time & Thought...',
      subtitleLine1: 'Stories, Poetry & Essays —',
      subtitleLine2: 'A Sanctuary for Thoughtful Readers',
      cta: 'Explore Special Issue',
    },
  },
  {
    id: 3,
    bgImageUrl: DEFAULT_BG_URL,
    bn: {
      titleHighlight: 'সৃজনের',
      titleMain: 'আলোয় নতুন দিগন্ত...',
      subtitleLine1: 'নবীন ও প্রবীণ লেখকের—',
      subtitleLine2: 'অনন্য সাহিত্য সম্ভার',
      cta: 'সব বিভাগ দেখুন',
    },
    en: {
      titleHighlight: 'New Horizons',
      titleMain: 'in Creative Writing...',
      subtitleLine1: 'Voices of Writers —',
      subtitleLine2: 'Heritage, Culture & Reflection',
      cta: 'Browse All Sections',
    },
  },
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/') && !file.mimetype.startsWith('video/')) {
      return cb(new Error('Only image or video files are allowed'));
    }
    return cb(null, true);
  },
});

function uploadHeroImageToCloudinary(buffer, slideIndex = 0, variant = 'desktop', resourceType = 'image') {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'lekhak-darpan/home',
        public_id:
          variant === 'mobile'
            ? `hero-bg-mobile-slide-${slideIndex + 1}`
            : `hero-bg-slide-${slideIndex + 1}`,
        resource_type: resourceType,
        overwrite: true,
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

async function getOrCreateHomeSettings() {
  let doc = await HomeSettings.findOne({ key: 'main' });
  if (!doc) {
    doc = await HomeSettings.create({
      key: 'main',
      bgImageUrl: DEFAULT_BG_URL,
      slides: DEFAULT_SLIDES,
    });
  } else if (!doc.slides || doc.slides.length === 0) {
    doc.slides = DEFAULT_SLIDES;
    await doc.save();
  }
  return doc;
}

router.get('/', async (_req, res) => {
  try {
    const doc = await getOrCreateHomeSettings();
    return res.json({
      bgImageUrl: doc.bgImageUrl || DEFAULT_BG_URL,
      slides: doc.slides,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load home settings' });
  }
});

router.put('/admin', requireAdmin, upload.any(), async (req, res) => {
  try {
    const doc = await getOrCreateHomeSettings();
    const prevSlides = Array.isArray(doc.slides) ? doc.slides : DEFAULT_SLIDES;

    let nextSlides = prevSlides.map((s, idx) => ({
      id: Number(s.id) || idx + 1,
      bgImageUrl: s.bgImageUrl || doc.bgImageUrl || DEFAULT_BG_URL,
      bgMediaType: s.bgMediaType || 'image',
      bgCloudinaryPublicId: s.bgCloudinaryPublicId || null,
      mobileBgImageUrl: s.mobileBgImageUrl || '',
      mobileBgMediaType: s.mobileBgMediaType || 'image',
      mobileBgCloudinaryPublicId: s.mobileBgCloudinaryPublicId || null,
      colors: {
        titleHighlight: s.colors?.titleHighlight || '#a31116',
        titleMain: s.colors?.titleMain || '#17120d',
        subtitle: s.colors?.subtitle || '#3a2c1e',
        buttonBg: s.colors?.buttonBg || '#b23612',
        buttonText: s.colors?.buttonText || '#fffaf0',
      },
      bn: s.bn,
      en: s.en,
    }));

    if (req.body?.slides) {
      const parsed = JSON.parse(req.body.slides);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return res.status(400).json({ error: 'Slides must be a non-empty array' });
      }
      nextSlides = parsed.map((s, idx) => {
        const existing = prevSlides[idx];
        return {
          id: Number(s.id) || idx + 1,
          bgImageUrl: s.bgImageUrl || existing?.bgImageUrl || doc.bgImageUrl || DEFAULT_BG_URL,
          bgMediaType: s.bgMediaType || existing?.bgMediaType || 'image',
          bgCloudinaryPublicId: existing?.bgCloudinaryPublicId || null,
          mobileBgImageUrl: s.mobileBgImageUrl ?? existing?.mobileBgImageUrl ?? '',
          mobileBgMediaType: s.mobileBgMediaType || existing?.mobileBgMediaType || 'image',
          mobileBgCloudinaryPublicId: existing?.mobileBgCloudinaryPublicId || null,
          colors: {
            titleHighlight: String(s.colors?.titleHighlight || existing?.colors?.titleHighlight || '#a31116').trim(),
            titleMain: String(s.colors?.titleMain || existing?.colors?.titleMain || '#17120d').trim(),
            subtitle: String(s.colors?.subtitle || existing?.colors?.subtitle || '#3a2c1e').trim(),
            buttonBg: String(s.colors?.buttonBg || existing?.colors?.buttonBg || '#b23612').trim(),
            buttonText: String(s.colors?.buttonText || existing?.colors?.buttonText || '#fffaf0').trim(),
          },
          bn: {
            titleHighlight: String(s.bn?.titleHighlight || '').trim(),
            titleMain: String(s.bn?.titleMain || '').trim(),
            subtitleLine1: String(s.bn?.subtitleLine1 || '').trim(),
            subtitleLine2: String(s.bn?.subtitleLine2 || '').trim(),
            cta: String(s.bn?.cta || '').trim(),
          },
          en: {
            titleHighlight: String(s.en?.titleHighlight || '').trim(),
            titleMain: String(s.en?.titleMain || '').trim(),
            subtitleLine1: String(s.en?.subtitleLine1 || '').trim(),
            subtitleLine2: String(s.en?.subtitleLine2 || '').trim(),
            cta: String(s.en?.cta || '').trim(),
          },
        };
      });
    }

    if (req.body?.resetBgIndices) {
      const resetIndices = JSON.parse(req.body.resetBgIndices);
      if (Array.isArray(resetIndices)) {
        resetIndices.forEach((idx) => {
          if (nextSlides[idx]) {
            nextSlides[idx].bgImageUrl = DEFAULT_BG_URL;
            nextSlides[idx].bgMediaType = 'image';
            nextSlides[idx].bgCloudinaryPublicId = null;
          }
        });
      }
    }

    if (req.body?.resetMobileBgIndices) {
      const resetMobIndices = JSON.parse(req.body.resetMobileBgIndices);
      if (Array.isArray(resetMobIndices)) {
        resetMobIndices.forEach((idx) => {
          if (nextSlides[idx]) {
            nextSlides[idx].mobileBgImageUrl = '';
            nextSlides[idx].mobileBgMediaType = 'image';
            nextSlides[idx].mobileBgCloudinaryPublicId = null;
          }
        });
      }
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    for (const file of uploadedFiles) {
      const isVideo = file.mimetype.startsWith('video/');
      if (!isVideo && file.size > 5 * 1024 * 1024) {
        return res.status(400).json({ error: 'Image files must be under 5 MB' });
      }
      const resourceType = isVideo ? 'video' : 'image';

      const desktopMatch = /^bgImage_(\d+)$/.exec(file.fieldname);
      if (desktopMatch) {
        const slideIndex = Number(desktopMatch[1]);
        if (!nextSlides[slideIndex]) continue;
        const result = await uploadHeroImageToCloudinary(
          file.buffer,
          slideIndex,
          'desktop',
          resourceType
        );
        nextSlides[slideIndex].bgImageUrl = result.secure_url;
        nextSlides[slideIndex].bgMediaType = resourceType;
        nextSlides[slideIndex].bgCloudinaryPublicId = result.public_id;
        continue;
      }

      const mobileMatch = /^mobileBgImage_(\d+)$/.exec(file.fieldname);
      if (mobileMatch) {
        const slideIndex = Number(mobileMatch[1]);
        if (!nextSlides[slideIndex]) continue;
        const result = await uploadHeroImageToCloudinary(
          file.buffer,
          slideIndex,
          'mobile',
          resourceType
        );
        nextSlides[slideIndex].mobileBgImageUrl = result.secure_url;
        nextSlides[slideIndex].mobileBgMediaType = resourceType;
        nextSlides[slideIndex].mobileBgCloudinaryPublicId = result.public_id;
      }
    }

    doc.slides = nextSlides;
    await doc.save();

    return res.json({
      message: 'Home page updated successfully',
      bgImageUrl: doc.slides[0]?.bgImageUrl || doc.bgImageUrl || DEFAULT_BG_URL,
      slides: doc.slides,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update home settings' });
  }
});

export default router;
