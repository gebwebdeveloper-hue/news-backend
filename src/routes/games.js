import express from 'express';
import GameSettings from '../models/GameSettings.js';
import XoMatch from '../models/XoMatch.js';
import DotsMatch from '../models/DotsMatch.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = express.Router();

const XO_WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function evaluateXoBoard(board) {
  for (const [a, b, c] of XO_WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c] };
    }
  }
  if (board.every((cell) => cell === 'X' || cell === 'O')) {
    return { winner: 'draw', line: [] };
  }
  return null;
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

const DEFAULT_ENABLED_GAMES = {
  xo: true,
  dots: true,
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
        dots: enabledGames.dots !== false,
        crossword: enabledGames.crossword !== false,
        sudoku: enabledGames.sudoku !== false,
        quiz: enabledGames.quiz !== false,
      };
    }

    if (Array.isArray(quizQuestions)) {
      doc.quizQuestions = quizQuestions.map((item, idx) => {
        const parsedStage = Number(item?.stage);
        const stage = Number.isInteger(parsedStage) && parsedStage >= 1 && parsedStage <= 5 ? parsedStage : 1;
        return {
          id: String(item?.id || `q_${Date.now()}_${idx}`),
          stage,
          bn: normalizeLocalizedQuestion(item?.bn),
          en: normalizeLocalizedQuestion(item?.en),
        };
      });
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

const STAGE_GUIDANCE = {
  1: 'Beginner / Popular: well-known Bengali and Indian authors, famous poems, and iconic literary works.',
  2: 'Intermediate: Rabindranath Tagore, Kazi Nazrul Islam, Sarat Chandra Chattopadhyay, Bankim Chandra, and classic novels.',
  3: 'Moderate-Hard: Bengali literary movements, Jibanananda Das, Sukanta Bhattacharya, famous literary characters, and Tripura cultural/literary heritage.',
  4: 'Advanced: Sahitya Akademi & Jnanpith awardees, literary journals, classical Sanskrit/Indian literature, and notable world literature.',
  5: 'Expert: Deep literary history, rare quotes, pseudonyms of famous Bengali/Indian writers, and Nobel/global literary milestones.',
};

const QUIZ_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          en: {
            type: 'OBJECT',
            properties: {
              q: { type: 'STRING' },
              options: { type: 'ARRAY', items: { type: 'STRING' } },
              answer: { type: 'INTEGER' },
            },
            required: ['q', 'options', 'answer'],
          },
          bn: {
            type: 'OBJECT',
            properties: {
              q: { type: 'STRING' },
              options: { type: 'ARRAY', items: { type: 'STRING' } },
              answer: { type: 'INTEGER' },
            },
            required: ['q', 'options', 'answer'],
          },
        },
        required: ['en', 'bn'],
      },
    },
  },
  required: ['questions'],
};

router.post('/admin/generate-quiz', requireAdmin, async (req, res) => {
  try {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const parsedStage = Number(req.body?.stage);
    const stage = Number.isInteger(parsedStage) && parsedStage >= 1 && parsedStage <= 5 ? parsedStage : 1;
    const parsedCount = Number(req.body?.count);
    const count = Number.isInteger(parsedCount) && parsedCount >= 1 && parsedCount <= 10 ? parsedCount : 5;
    const topic = String(req.body?.topic || '').trim();

    const doc = await getOrCreateGameSettings();
    const existingList = (doc.quizQuestions || [])
      .map((item) => item?.en?.q || item?.bn?.q)
      .filter(Boolean)
      .slice(-40);

    const prompt = [
      `Generate ${count} accurate, engaging multiple-choice literature quiz questions for "Lekhak Darpan", a Bengali literary magazine.`,
      `Target Stage: Stage ${stage} of 5 (${STAGE_GUIDANCE[stage]}).`,
      topic ? `Specific Topic / Focus: ${topic}.` : 'Focus on Bengali, Indian, and classic world literature.',
      'Requirements:',
      '- Provide BOTH English ("en") and natural, grammatically correct Bengali ("bn") translations for every question and its 4 options.',
      '- Each question must have exactly 4 distinct options and 1 unambiguously correct answer ("answer" index 0, 1, 2, or 3).',
      '- The correct answer index must match the same option in both "en" and "bn".',
      '- Ensure factual accuracy; do not invent book titles, authors, or awards.',
      existingList.length > 0
        ? `- Do NOT repeat or closely paraphrase any of these existing questions:\n${existingList.map((q) => `  * ${q}`).join('\n')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;
    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: QUIZ_RESPONSE_SCHEMA,
        },
      }),
    });

    const geminiJson = await geminiRes.json();
    if (!geminiRes.ok) {
      const msg = geminiJson?.error?.message || 'Gemini API request failed';
      return res.status(502).json({ error: msg });
    }

    const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({ error: 'Gemini returned invalid JSON. Please try again.' });
    }

    const rawQuestions = Array.isArray(parsed?.questions) ? parsed.questions : [];
    const now = Date.now();
    const generated = rawQuestions
      .map((item, idx) => ({
        id: `q_ai_${now}_${idx}`,
        stage,
        en: normalizeLocalizedQuestion(item?.en),
        bn: normalizeLocalizedQuestion(item?.bn),
      }))
      .filter(
        (item) =>
          item.en.q &&
          item.bn.q &&
          item.en.options.every(Boolean) &&
          item.bn.options.every(Boolean)
      );

    if (generated.length === 0) {
      return res.status(502).json({ error: 'No valid questions were generated. Please try again.' });
    }

    return res.json({ questions: generated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate quiz questions' });
  }
});

router.post('/xo/create', requireAuth, async (req, res) => {
  try {
    const playerId = String(req.body?.playerId || '').trim();
    const playerName = String(req.body?.playerName || 'Player X').trim() || 'Player X';
    if (!playerId) {
      return res.status(400).json({ error: 'playerId is required' });
    }

    let roomCode = generateRoomCode();
    for (let i = 0; i < 5; i += 1) {
      // Ensure room code is unique among active matches
      // eslint-disable-next-line no-await-in-loop
      const exists = await XoMatch.exists({ roomCode });
      if (!exists) break;
      roomCode = generateRoomCode();
    }

    const match = await XoMatch.create({
      roomCode,
      board: Array(9).fill(''),
      playerXId: playerId,
      playerXName: playerName,
      turn: 'X',
      status: 'waiting',
    });

    return res.status(201).json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create room' });
  }
});

router.post('/xo/join', requireAuth, async (req, res) => {
  try {
    const roomCode = String(req.body?.roomCode || '').toUpperCase().trim();
    const playerId = String(req.body?.playerId || '').trim();
    const playerName = String(req.body?.playerName || 'Player O').trim() || 'Player O';
    if (!roomCode || !playerId) {
      return res.status(400).json({ error: 'Room code and playerId are required' });
    }

    const match = await XoMatch.findOne({ roomCode });
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }

    if (match.playerXId === playerId || match.playerOId === playerId) {
      return res.json({ match });
    }

    if (match.playerOId) {
      return res.status(409).json({ error: 'Room is already full' });
    }

    match.playerOId = playerId;
    match.playerOName = playerName;
    match.status = 'playing';
    await match.save();

    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to join room' });
  }
});

router.get('/xo/:roomCode', async (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').toUpperCase().trim();
    const match = await XoMatch.findOne({ roomCode }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch room' });
  }
});

router.post('/xo/:roomCode/move', requireAuth, async (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').toUpperCase().trim();
    const playerId = String(req.body?.playerId || '').trim();
    const index = Number(req.body?.index);

    if (!playerId || !Number.isInteger(index) || index < 0 || index > 8) {
      return res.status(400).json({ error: 'Invalid move parameters' });
    }

    const match = await XoMatch.findOne({ roomCode });
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }
    if (match.status !== 'playing') {
      return res.status(400).json({ error: 'Match is not active' });
    }

    const symbol =
      match.playerXId === playerId ? 'X' : match.playerOId === playerId ? 'O' : null;
    if (!symbol) {
      return res.status(403).json({ error: 'You are not a player in this match' });
    }
    if (match.turn !== symbol) {
      return res.status(400).json({ error: 'Not your turn' });
    }
    if (match.board[index]) {
      return res.status(400).json({ error: 'Cell is already occupied' });
    }

    const nextBoard = [...match.board];
    nextBoard[index] = symbol;
    match.board = nextBoard;

    const outcome = evaluateXoBoard(nextBoard);
    if (outcome) {
      match.status = 'finished';
      match.winner = outcome.winner;
      match.winningLine = outcome.line;
    } else {
      match.turn = symbol === 'X' ? 'O' : 'X';
    }

    await match.save();
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to record move' });
  }
});

router.post('/xo/:roomCode/rematch', requireAuth, async (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').toUpperCase().trim();
    const playerId = String(req.body?.playerId || '').trim();

    const match = await XoMatch.findOne({ roomCode });
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }
    if (match.playerXId !== playerId && match.playerOId !== playerId) {
      return res.status(403).json({ error: 'Not a player in this match' });
    }
    if (!match.playerOId) {
      return res.status(400).json({ error: 'Waiting for second player to join' });
    }

    match.board = Array(9).fill('');
    match.winner = '';
    match.winningLine = [];
    match.turn = 'X';
    match.status = 'playing';
    await match.save();

    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to restart match' });
  }
});

function createInitialDotsState(size = 4) {
  return {
    hLines: Array((size + 1) * size).fill(false),
    vLines: Array(size * (size + 1)).fill(false),
    boxes: Array(size * size).fill(''),
  };
}

router.post('/dots/create', requireAuth, async (req, res) => {
  try {
    const playerId = String(req.body?.playerId || '').trim();
    const playerName = String(req.body?.playerName || 'Player 1').trim() || 'Player 1';
    const parsedSize = Number(req.body?.size);
    const size = Number.isInteger(parsedSize) && parsedSize >= 3 && parsedSize <= 5 ? parsedSize : 4;
    if (!playerId) {
      return res.status(400).json({ error: 'playerId is required' });
    }

    let roomCode = generateRoomCode();
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const exists = await DotsMatch.exists({ roomCode });
      if (!exists) break;
      roomCode = generateRoomCode();
    }

    const initial = createInitialDotsState(size);
    const match = await DotsMatch.create({
      roomCode,
      size,
      ...initial,
      player1Id: playerId,
      player1Name: playerName,
      turn: 'P1',
      scores: { P1: 0, P2: 0 },
      status: 'waiting',
    });

    return res.status(201).json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create room' });
  }
});

router.post('/dots/join', requireAuth, async (req, res) => {
  try {
    const roomCode = String(req.body?.roomCode || '').toUpperCase().trim();
    const playerId = String(req.body?.playerId || '').trim();
    const playerName = String(req.body?.playerName || 'Player 2').trim() || 'Player 2';
    if (!roomCode || !playerId) {
      return res.status(400).json({ error: 'Room code and playerId are required' });
    }

    const match = await DotsMatch.findOne({ roomCode });
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }

    if (match.player1Id === playerId || match.player2Id === playerId) {
      return res.json({ match });
    }

    if (match.player2Id) {
      return res.status(409).json({ error: 'Room is already full' });
    }

    match.player2Id = playerId;
    match.player2Name = playerName;
    match.status = 'playing';
    await match.save();

    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to join room' });
  }
});

router.get('/dots/:roomCode', async (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').toUpperCase().trim();
    const match = await DotsMatch.findOne({ roomCode }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to fetch room' });
  }
});

router.post('/dots/:roomCode/move', requireAuth, async (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').toUpperCase().trim();
    const playerId = String(req.body?.playerId || '').trim();
    const orientation = req.body?.orientation === 'v' ? 'v' : req.body?.orientation === 'h' ? 'h' : '';
    const index = Number(req.body?.index);

    if (!playerId || !orientation || !Number.isInteger(index) || index < 0) {
      return res.status(400).json({ error: 'Invalid move parameters' });
    }

    const match = await DotsMatch.findOne({ roomCode });
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }
    if (match.status !== 'playing') {
      return res.status(400).json({ error: 'Match is not active' });
    }

    const playerKey =
      match.player1Id === playerId ? 'P1' : match.player2Id === playerId ? 'P2' : null;
    if (!playerKey) {
      return res.status(403).json({ error: 'You are not a player in this match' });
    }
    if (match.turn !== playerKey) {
      return res.status(400).json({ error: 'Not your turn' });
    }

    const size = Number(match.size) || 4;
    const targetLines = orientation === 'h' ? [...match.hLines] : [...match.vLines];
    if (index >= targetLines.length) {
      return res.status(400).json({ error: 'Line index out of bounds' });
    }
    if (targetLines[index]) {
      return res.status(400).json({ error: 'Line is already drawn' });
    }

    targetLines[index] = true;
    if (orientation === 'h') {
      match.hLines = targetLines;
    } else {
      match.vLines = targetLines;
    }

    const nextBoxes = [...match.boxes];
    let completed = 0;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const boxIdx = r * size + c;
        if (nextBoxes[boxIdx]) continue;
        const top = match.hLines[r * size + c];
        const bottom = match.hLines[(r + 1) * size + c];
        const left = match.vLines[r * (size + 1) + c];
        const right = match.vLines[r * (size + 1) + (c + 1)];
        if (top && bottom && left && right) {
          nextBoxes[boxIdx] = playerKey;
          completed += 1;
        }
      }
    }

    match.boxes = nextBoxes;
    const p1Score = nextBoxes.filter((b) => b === 'P1').length;
    const p2Score = nextBoxes.filter((b) => b === 'P2').length;
    match.scores = { P1: p1Score, P2: p2Score };

    if (p1Score + p2Score >= size * size) {
      match.status = 'finished';
      match.winner = p1Score > p2Score ? 'P1' : p2Score > p1Score ? 'P2' : 'draw';
    } else if (completed === 0) {
      match.turn = playerKey === 'P1' ? 'P2' : 'P1';
    }

    await match.save();
    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to record move' });
  }
});

router.post('/dots/:roomCode/rematch', requireAuth, async (req, res) => {
  try {
    const roomCode = String(req.params.roomCode || '').toUpperCase().trim();
    const playerId = String(req.body?.playerId || '').trim();

    const match = await DotsMatch.findOne({ roomCode });
    if (!match) {
      return res.status(404).json({ error: 'Room not found' });
    }
    if (match.player1Id !== playerId && match.player2Id !== playerId) {
      return res.status(403).json({ error: 'Not a player in this match' });
    }
    if (!match.player2Id) {
      return res.status(400).json({ error: 'Waiting for second player to join' });
    }

    const size = Number(match.size) || 4;
    const initial = createInitialDotsState(size);
    match.hLines = initial.hLines;
    match.vLines = initial.vLines;
    match.boxes = initial.boxes;
    match.scores = { P1: 0, P2: 0 };
    match.winner = '';
    match.turn = 'P1';
    match.status = 'playing';
    await match.save();

    return res.json({ match });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to restart match' });
  }
});

router.post('/quiz/complete-stage', requireAuth, async (req, res) => {
  try {
    const stage = Number(req.body?.stage);
    const score = Number(req.body?.score);
    const total = Number(req.body?.total);

    if (!Number.isInteger(stage) || stage < 1 || stage > 5 || !Number.isFinite(total) || total <= 0) {
      return res.status(400).json({ error: 'Invalid stage or score payload' });
    }

    const currentUnlocked = Number(req.user.quizUnlockedStage) || 1;
    const passed = score / total >= 0.5;
    let nextUnlocked = currentUnlocked;

    if (passed && stage >= currentUnlocked && currentUnlocked < 5) {
      nextUnlocked = Math.min(5, stage + 1);
      req.user.quizUnlockedStage = nextUnlocked;
      await req.user.save();
    }

    return res.json({
      ok: true,
      passed,
      percentage: Math.round((score / total) * 100),
      quizUnlockedStage: nextUnlocked,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to record stage result' });
  }
});

export default router;
