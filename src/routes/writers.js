import express from 'express';
import multer from 'multer';
import cloudinary from '../config/cloudinary.js';
import Writer from '../models/Writer.js';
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

function uploadWriterPhotoToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'lekhak-darpan/writers',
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

const DEFAULT_WRITERS = [
  {
    slug: 'anirban-debbarma',
    email: 'anirban.debbarma@lekhakdarpan.in',
    photo: '',
    order: 1,
    bn: {
      name: 'অনির্বাণ দেববর্মা',
      address: 'কৃষ্ণনগর, আগরতলা, ত্রিপুরা – ৭৯৯০০১',
      about:
        'ত্রিপুরার লোকসংস্কৃতি, ইতিহাস ও আধুনিক বাংলা কথাসাহিত্যের বিশিষ্ট গবেষক ও প্রাবন্ধিক। দীর্ঘ দুই দশক ধরে উত্তর-পূর্ব ভারতের সাহিত্য পত্রিকায় নিয়মিত লিখে চলেছেন।',
      tags: [
        { label: 'রাজমালা ও ত্রিপুরার ইতিহাস (গ্রন্থ)', href: '#books-rajmala' },
        { label: 'গোমতী তীরের উপাখ্যান (গল্প)', href: '#lekha-gomati' },
        { label: 'উত্তর-পূর্বের লোকগাথা (প্রবন্ধ)', href: '#lekha-folklore' },
      ],
    },
    en: {
      name: 'Anirban Debbarma',
      address: 'Krishnanagar, Agartala, Tripura – 799001',
      about:
        'Researcher and essayist specializing in Tripura’s folk culture, history, and modern Bengali fiction. He has been contributing to Northeast Indian literary journals for over two decades.',
      tags: [
        { label: 'Rajmala & History of Tripura (Book)', href: '#books-rajmala' },
        { label: 'Tales of the Gomati Bank (Story)', href: '#lekha-gomati' },
        { label: 'Folklore of the Northeast (Essay)', href: '#lekha-folklore' },
      ],
    },
  },
  {
    slug: 'madhumita-chakraborty',
    email: 'madhumita.c@lekhakdarpan.in',
    photo: '',
    order: 2,
    bn: {
      name: 'মধুমিতা চক্রবর্তী',
      address: 'কলেজ টিলা, আগরতলা, ত্রিপুরা – ৭৯৯০০৪',
      about:
        'সমসাময়িক বাংলা কবিতা ও ছোটগল্পের পরিচিত মুখ। তাঁর লেখায় নাগরিক জীবন, প্রকৃতি এবং মানুষের অন্তর্গত অনুভব গভীরভাবে উঠে আসে।',
      tags: [
        { label: 'মেঘলা বিকেলের চিঠি (কাব্যগ্রন্থ)', href: '#books-meghla' },
        { label: 'শরতের নীরবতা (কবিতা)', href: '#lekha-sharat' },
        { label: 'ফিরে আসার গল্প (ছোটগল্প)', href: '#lekha-phire-asha' },
      ],
    },
    en: {
      name: 'Madhumita Chakraborty',
      address: 'College Tilla, Agartala, Tripura – 799004',
      about:
        'A prominent voice in contemporary Bengali poetry and short fiction, exploring urban life, nature, and quiet human emotions.',
      tags: [
        { label: 'Letters of a Cloudy Afternoon (Poetry Book)', href: '#books-meghla' },
        { label: 'Silence of Autumn (Poem)', href: '#lekha-sharat' },
        { label: 'Story of Return (Short Story)', href: '#lekha-phire-asha' },
      ],
    },
  },
  {
    slug: 'subrata-bhattacharjee',
    email: 'subrata.b@lekhakdarpan.in',
    photo: '',
    order: 3,
    bn: {
      name: 'সুব্রত ভট্টাচার্য',
      address: 'ধর্মনগর, উত্তর ত্রিপুরা – ৭৯৯২৫০',
      about:
        'সাহিত্য সমালোচক, অনুবাদক ও প্রাবন্ধিক। বাংলা ও ইংরেজি সাহিত্যের তুলনামূলক আলোচনা এবং তরুণ লেখকদের দিকনির্দেশনায় তাঁর অবদান উল্লেখযোগ্য।',
      tags: [
        { label: 'সময়ের দর্পণে সাহিত্য (প্রবন্ধ সংকলন)', href: '#books-somoyer-dorpon' },
        { label: 'আধুনিক কবিতার ভাষা (সমালোচনা)', href: '#lekha-kobitar-bhasha' },
        { label: 'অনুবাদ গল্প: দূর দিগন্ত', href: '#lekha-dur-digonto' },
      ],
    },
    en: {
      name: 'Subrata Bhattacharjee',
      address: 'Dharmanagar, North Tripura – 799250',
      about:
        'Literary critic, translator, and essayist known for comparative studies in Bengali and English literature and mentoring emerging writers.',
      tags: [
        { label: 'Literature in the Mirror of Time (Essays)', href: '#books-somoyer-dorpon' },
        { label: 'Language of Modern Poetry (Criticism)', href: '#lekha-kobitar-bhasha' },
        { label: 'Translated Story: Distant Horizon', href: '#lekha-dur-digonto' },
      ],
    },
  },
  {
    slug: 'indrani-sarkar',
    email: 'indrani.s@lekhakdarpan.in',
    photo: '',
    order: 4,
    bn: {
      name: 'ইন্দ্রাণী সরকার',
      address: 'উদয়পুর, গোমতী জেলা, ত্রিপুরা – ৭৯৯১২0',
      about:
        'কথাসাহিত্যিক ও শিশুসাহিত্যিক। ত্রিপুরার গ্রামীণ সমাজ, ঐতিহ্য এবং কিশোরপাঠ্য অ্যাডভেঞ্চার গল্প রচনায় বিশেষভাবে সমাদৃত।',
      tags: [
        { label: 'সবুজ পাহাড়ের রহস্য (কিশোর উপন্যাস)', href: '#books-sobuj-pahar' },
        { label: 'ভোরের পাখি (ছোটগল্প)', href: '#lekha-bhorer-pakhi' },
        { label: 'মাটির গন্ধ (ধারাবাহিক গল্প)', href: '#lekha-matir-gondho' },
      ],
    },
    en: {
      name: 'Indrani Sarkar',
      address: 'Udaipur, Gomati District, Tripura – 799120',
      about:
        'Fiction writer and children’s author celebrated for stories rooted in Tripura’s rural heritage and young-adult adventures.',
      tags: [
        { label: 'Mystery of the Green Hills (Novel)', href: '#books-sobuj-pahar' },
        { label: 'Morning Bird (Short Story)', href: '#lekha-bhorer-pakhi' },
        { label: 'Scent of the Soil (Serial Story)', href: '#lekha-matir-gondho' },
      ],
    },
  },
];

async function ensureDefaultWriters() {
  const count = await Writer.countDocuments();
  if (count === 0) {
    await Writer.insertMany(DEFAULT_WRITERS);
  }
}

function makeSlug(name) {
  const base = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return base ? `${base}-${Date.now().toString(36)}` : `writer-${Date.now().toString(36)}`;
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return tags
    .map((t) => ({
      label: String(t?.label || '').trim(),
      href: String(t?.href || '#books').trim() || '#books',
    }))
    .filter((t) => t.label);
}

router.get('/', async (_req, res) => {
  try {
    await ensureDefaultWriters();
    const writers = await Writer.find({}).sort({ order: 1, createdAt: 1 }).lean();
    return res.json({ writers });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load writers' });
  }
});

router.post('/upload-photo', requireAdmin, upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file' });
    }
    const result = await uploadWriterPhotoToCloudinary(req.file.buffer);
    return res.json({ ok: true, photoUrl: result.secure_url });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to upload image' });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  try {
    const { email = '', photo = '', order = 0, bn = {}, en = {} } = req.body || {};
    const enName = String(en.name || '').trim();
    const bnName = String(bn.name || '').trim();
    if (!enName && !bnName) {
      return res.status(400).json({ error: 'Writer name (English or Bengali) is required' });
    }

    const writer = await Writer.create({
      slug: makeSlug(enName || bnName),
      email: String(email).trim(),
      photo: String(photo).trim(),
      order: Number(order) || 0,
      en: {
        name: enName,
        address: String(en.address || '').trim(),
        about: String(en.about || '').trim(),
        tags: normalizeTags(en.tags),
      },
      bn: {
        name: bnName,
        address: String(bn.address || '').trim(),
        about: String(bn.about || '').trim(),
        tags: normalizeTags(bn.tags),
      },
    });

    return res.status(201).json({ ok: true, writer });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create writer' });
  }
});

router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { email = '', photo = '', order = 0, bn = {}, en = {} } = req.body || {};
    const enName = String(en.name || '').trim();
    const bnName = String(bn.name || '').trim();
    if (!enName && !bnName) {
      return res.status(400).json({ error: 'Writer name (English or Bengali) is required' });
    }

    const writer = await Writer.findByIdAndUpdate(
      req.params.id,
      {
        email: String(email).trim(),
        photo: String(photo).trim(),
        order: Number(order) || 0,
        en: {
          name: enName,
          address: String(en.address || '').trim(),
          about: String(en.about || '').trim(),
          tags: normalizeTags(en.tags),
        },
        bn: {
          name: bnName,
          address: String(bn.address || '').trim(),
          about: String(bn.about || '').trim(),
          tags: normalizeTags(bn.tags),
        },
      },
      { new: true }
    ).lean();

    if (!writer) {
      return res.status(404).json({ error: 'Writer not found' });
    }
    return res.json({ ok: true, writer });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update writer' });
  }
});

router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await Writer.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Writer not found' });
    }
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to delete writer' });
  }
});

export default router;
