import express from 'express';
import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import Announcement from '../models/Announcement.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf') {
      return cb(null, true);
    }
    return cb(new Error('Only image or PDF files are allowed'));
  },
});

function uploadAttachmentToCloudinary(buffer, mimetype, originalname) {
  const isPdf = mimetype === 'application/pdf';
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'lekhak-darpan/announcements',
        resource_type: isPdf ? 'raw' : 'image',
        ...(isPdf ? { format: 'pdf' } : {}),
        use_filename: true,
        unique_filename: true,
        filename_override: originalname,
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

function sanitizeLocalized(input = {}) {
  return {
    title: String(input.title || '').trim(),
    summary: String(input.summary || '').trim(),
    body: String(input.body || '').trim(),
    category: String(input.category || '').trim(),
    linkLabel: String(input.linkLabel || '').trim(),
  };
}

function parseOptionalDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const AI_SYSTEM_PROMPT = `You are an editorial assistant for "Lekhak Darpan" (লেখক দর্পণ), a bilingual Bengali and English literary magazine.
Today's date is ${new Date().toISOString().slice(0, 10)}.
Given a user's short prompt, generate a complete, publication-ready bilingual announcement in both Bengali (bn) and English (en).
Only set "expiresAt" to a future "YYYY-MM-DD" date if the user's prompt explicitly mentions a deadline or end date; otherwise set "expiresAt" to "".
Return ONLY valid JSON with this exact shape:
{
  "isPinned": boolean,
  "expiresAt": "YYYY-MM-DD" or "",
  "bn": {
    "title": "concise Bengali headline",
    "category": "short Bengali category e.g. জরুরি বিজ্ঞপ্তি, প্রতিযোগিতা, বিশেষ সংখ্যা, অনুষ্ঠান",
    "summary": "1-2 sentence Bengali summary",
    "body": "well-formatted multi-sentence Bengali announcement body",
    "linkLabel": "short Bengali CTA label e.g. বিস্তারিত দেখুন"
  },
  "en": {
    "title": "concise English headline",
    "category": "short English category e.g. Notice, Contest, Special Issue, Event",
    "summary": "1-2 sentence English summary",
    "body": "well-formatted multi-sentence English announcement body",
    "linkLabel": "short English CTA label e.g. Learn More"
  }
}`;

function extractJsonObject(rawText) {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

async function generateAnnouncementWithAI(prompt) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.5,
        },
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || 'Gemini API request failed');
    }
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini API');
    return extractJsonObject(text);
  }

  if (openaiKey) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        temperature: 0.5,
        messages: [
          { role: 'system', content: AI_SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error?.message || 'OpenAI API request failed');
    }
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty response from OpenAI API');
    return extractJsonObject(text);
  }

  const err = new Error(
    'No AI API key configured. Add GEMINI_API_KEY or OPENAI_API_KEY to backend/.env.'
  );
  err.statusCode = 400;
  throw err;
}

// Public: active, non-expired announcements
router.get('/', async (_req, res) => {
  try {
    const now = new Date();
    const announcements = await Announcement.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ isPinned: -1, order: 1, publishedAt: -1, createdAt: -1 })
      .lean();
    return res.json({ announcements });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load announcements' });
  }
});

// Admin: all announcements including inactive/expired
router.get('/all', requireAdmin, async (_req, res) => {
  try {
    const announcements = await Announcement.find({})
      .sort({ isPinned: -1, order: 1, publishedAt: -1, createdAt: -1 })
      .lean();
    return res.json({ announcements });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load announcements' });
  }
});

// Admin: generate bilingual announcement draft with AI
router.post('/generate-ai', requireAdmin, async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      return res.status(400).json({ error: 'Please describe the announcement you want to create.' });
    }

    const generated = await generateAnnouncementWithAI(prompt);
    const rawExpiry =
      typeof generated?.expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(generated.expiresAt)
        ? generated.expiresAt
        : '';
    const todayStr = new Date().toISOString().slice(0, 10);
    return res.json({
      ok: true,
      draft: {
        isPinned: Boolean(generated?.isPinned),
        expiresAt: rawExpiry && rawExpiry > todayStr ? rawExpiry : '',
        bn: sanitizeLocalized(generated?.bn),
        en: sanitizeLocalized(generated?.en),
      },
    });
  } catch (err) {
    return res
      .status(err.statusCode || 500)
      .json({ error: err.message || 'Failed to generate announcement' });
  }
});

// Admin: upload image or PDF attachment
router.post('/upload-attachment', requireAdmin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image or PDF file' });
    }
    const isPdf = req.file.mimetype === 'application/pdf';
    const result = await uploadAttachmentToCloudinary(
      req.file.buffer,
      req.file.mimetype,
      req.file.originalname
    );
    return res.json({
      ok: true,
      attachmentUrl: result.secure_url,
      attachmentType: isPdf ? 'pdf' : 'image',
      attachmentName: req.file.originalname || '',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to upload attachment' });
  }
});

// Admin: create announcement
router.post('/', requireAdmin, async (req, res) => {
  try {
    const {
      isPinned = false,
      isActive = true,
      publishedAt,
      expiresAt,
      order = 0,
      attachmentUrl = '',
      attachmentType = '',
      attachmentName = '',
      linkUrl = '',
      bn = {},
      en = {},
    } = req.body || {};

    const cleanEn = sanitizeLocalized(en);
    const cleanBn = sanitizeLocalized(bn);
    if (!cleanEn.title && !cleanBn.title) {
      return res.status(400).json({ error: 'Title (English or Bengali) is required' });
    }

    const announcement = await Announcement.create({
      isPinned: Boolean(isPinned),
      isActive: Boolean(isActive),
      publishedAt: parseOptionalDate(publishedAt) || new Date(),
      expiresAt: parseOptionalDate(expiresAt),
      order: Number(order) || 0,
      attachmentUrl: String(attachmentUrl || '').trim(),
      attachmentType: ['image', 'pdf'].includes(attachmentType) ? attachmentType : '',
      attachmentName: String(attachmentName || '').trim(),
      linkUrl: String(linkUrl || '').trim(),
      bn: cleanBn,
      en: cleanEn,
    });

    return res.status(201).json({ ok: true, announcement });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create announcement' });
  }
});

// Admin: update announcement
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const {
      isPinned = false,
      isActive = true,
      publishedAt,
      expiresAt,
      order = 0,
      attachmentUrl = '',
      attachmentType = '',
      attachmentName = '',
      linkUrl = '',
      bn = {},
      en = {},
    } = req.body || {};

    const cleanEn = sanitizeLocalized(en);
    const cleanBn = sanitizeLocalized(bn);
    if (!cleanEn.title && !cleanBn.title) {
      return res.status(400).json({ error: 'Title (English or Bengali) is required' });
    }

    const announcement = await Announcement.findByIdAndUpdate(
      req.params.id,
      {
        isPinned: Boolean(isPinned),
        isActive: Boolean(isActive),
        publishedAt: parseOptionalDate(publishedAt) || new Date(),
        expiresAt: parseOptionalDate(expiresAt),
        order: Number(order) || 0,
        attachmentUrl: String(attachmentUrl || '').trim(),
        attachmentType: ['image', 'pdf'].includes(attachmentType) ? attachmentType : '',
        attachmentName: String(attachmentName || '').trim(),
        linkUrl: String(linkUrl || '').trim(),
        bn: cleanBn,
        en: cleanEn,
      },
      { new: true }
    ).lean();

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    return res.json({ ok: true, announcement });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update announcement' });
  }
});

// Admin: delete announcement
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Announcement.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete announcement' });
  }
});

export default router;
