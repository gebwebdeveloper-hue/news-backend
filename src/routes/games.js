import express from 'express';
import GameSettings from '../models/GameSettings.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

const DEFAULT_ENABLED_GAMES = {
  xo: true,
  crossword: true,
  sudoku: true,
  quiz: true,
};

const DEFAULT_QUIZ_QUESTIONS = [
  {
    id: 'q1',
    bn: {
      q: 'ত্রিপুরার রাজবংশের প্রাচীন ইতিহাস কোন গ্রন্থে লিপিবদ্ধ আছে?',
      options: ['রাজমালা', 'চৈতন্যচরিতামৃত', 'মনসামঙ্গল', 'অন্নদামঙ্গল'],
      answer: 0,
    },
    en: {
      q: 'Which historic chronicle records the royal dynasty of Tripura?',
      options: ['Rajmala', 'Chaitanya Charitamrita', 'Manasamangal', 'Annadamangal'],
      answer: 0,
    },
  },
  {
    id: 'q2',
    bn: {
      q: '“গীতাঞ্জলি” কাব্যগ্রন্থের জন্য কে নোবেল পুরস্কার লাভ করেন?',
      options: ['কাজী নজরুল ইসলাম', 'রবীন্দ্রনাথ ঠাকুর', 'জীবনানন্দ দাশ', 'মাইকেল মধুসূদন দত্ত'],
      answer: 1,
    },
    en: {
      q: 'Who won the Nobel Prize in Literature for "Gitanjali"?',
      options: ['Kazi Nazrul Islam', 'Rabindranath Tagore', 'Jibanananda Das', 'Michael Madhusudan Dutt'],
      answer: 1,
    },
  },
  {
    id: 'q3',
    bn: {
      q: '“বিদ্রোহী” কবিতার রচয়িতা কে?',
      options: ['সুকান্ত ভট্টাচার্য', 'সত্যেন্দ্রনাথ দত্ত', 'কাজী নজরুল ইসলাম', 'জসীমউদ্দীন'],
      answer: 2,
    },
    en: {
      q: 'Who wrote the iconic Bengali poem "Bidrohi" (The Rebel)?',
      options: ['Sukanta Bhattacharya', 'Satyendranath Dutta', 'Kazi Nazrul Islam', 'Jasimuddin'],
      answer: 2,
    },
  },
  {
    id: 'q4',
    bn: {
      q: 'ত্রিপুরার বিখ্যাত প্রাসাদ “উজ্জয়ন্ত প্রাসাদ” কোন শহরে অবস্থিত?',
      options: ['উদয়পুর', 'ধর্মনগর', 'আগরতলা', 'কৈলাসহর'],
      answer: 2,
    },
    en: {
      q: 'In which city is Tripura’s famous Ujjayanta Palace located?',
      options: ['Udaipur', 'Dharmanagar', 'Agartala', 'Kailashahar'],
      answer: 2,
    },
  },
];

async function getOrCreateGameSettings() {
  let doc = await GameSettings.findOne({ key: 'main' });
  if (!doc) {
    doc = await GameSettings.create({
      key: 'main',
      enabledGames: DEFAULT_ENABLED_GAMES,
      quizQuestions: DEFAULT_QUIZ_QUESTIONS,
    });
  } else if (!doc.quizQuestions || doc.quizQuestions.length === 0) {
    doc.quizQuestions = DEFAULT_QUIZ_QUESTIONS;
    await doc.save();
  }
  return doc;
}

function normalizeLocalizedQuestion(raw) {
  const options = Array.isArray(raw?.options)
    ? [0, 1, 2, 3].map((i) => String(raw.options[i] || '').trim())
    : ['', '', '', ''];
  const parsedAns = Number(raw?.answer);
  const answer = Number.isInteger(parsedAns) && parsedAns >= 0 && parsedAns <= 3 ? parsedAns : 0;
  return {
    q: String(raw?.q || '').trim(),
    options,
    answer,
  };
}

router.get('/', async (_req, res) => {
  try {
    const doc = await getOrCreateGameSettings();
    return res.json({
      enabledGames: doc.enabledGames || DEFAULT_ENABLED_GAMES,
      quizQuestions: doc.quizQuestions,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load games settings' });
  }
});

router.put('/admin', requireAdmin, async (req, res) => {
  try {
    const doc = await getOrCreateGameSettings();
    const { enabledGames, quizQuestions } = req.body || {};

    if (enabledGames && typeof enabledGames === 'object') {
      doc.enabledGames = {
        xo: enabledGames.xo !== false,
        crossword: enabledGames.crossword !== false,
        sudoku: enabledGames.sudoku !== false,
        quiz: enabledGames.quiz !== false,
      };
    }

    if (Array.isArray(quizQuestions)) {
      doc.quizQuestions = quizQuestions.map((item, idx) => ({
        id: String(item?.id || `q_${Date.now()}_${idx}`),
        bn: normalizeLocalizedQuestion(item?.bn),
        en: normalizeLocalizedQuestion(item?.en),
      }));
    }

    await doc.save();

    return res.json({
      message: 'Games settings updated successfully',
      enabledGames: doc.enabledGames,
      quizQuestions: doc.quizQuestions,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to update games settings' });
  }
});

export default router;
