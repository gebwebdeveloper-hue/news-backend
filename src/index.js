import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import authRoutes from './routes/auth.js';
import newspaperRoutes from './routes/newspapers.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import homeRoutes from './routes/home.js';
import gamesRoutes from './routes/games.js';
import contactRoutes from './routes/contact.js';
import writersRoutes from './routes/writers.js';
import adsRoutes from './routes/ads.js';
import announcementsRoutes from './routes/announcements.js';

const app = express();
const PORT = process.env.PORT || 5000;

function buildAllowedOrigins() {
  const raw = process.env.FRONTEND_URL || 'http://localhost:5173';
  const origins = new Set();
  for (const entry of raw.split(',')) {
    const trimmed = entry.trim().replace(/\/+$/, '');
    if (!trimmed) continue;
    origins.add(trimmed);
    try {
      const url = new URL(trimmed);
      const port = url.port ? `:${url.port}` : '';
      if (url.hostname.startsWith('www.')) {
        origins.add(`${url.protocol}//${url.hostname.slice(4)}${port}`);
      } else if (url.hostname !== 'localhost' && !/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) {
        origins.add(`${url.protocol}//www.${url.hostname}${port}`);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return origins;
}

const allowedOrigins = buildAllowedOrigins();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'lekhak-darpan-api' });
});

app.use('/api/auth', authRoutes);
app.use('/api/newspapers', newspaperRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/writers', writersRoutes);
app.use('/api/ads', adsRoutes);
app.use('/api/home', homeRoutes);
app.use('/api/games', gamesRoutes);
app.use('/api/announcements', announcementsRoutes);

async function ensureRazorpayTestUser() {
  const email = 'razorpaytest@lekhakdarpan.in';
  const existing = await User.exists({ email });
  if (!existing) {
    const passwordHash = await bcrypt.hash('Razorpay@Test2026', 10);
    await User.create({
      name: 'Razorpay Reviewer',
      email,
      passwordHash,
    });
  }
}

connectDB()
  .then(async () => {
    await ensureRazorpayTestUser().catch((err) => {
      console.error('Failed to seed Razorpay test user:', err.message);
    });
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database connection failed:', err);
    process.exit(1);
  });
