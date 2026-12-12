import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.userId).select('-passwordHash');
  } catch {
    req.user = null;
  }
  return next();
}

export async function requireAuth(req, res, next) {
  await optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    return next();
  });
}

export function requireAdmin(req, res, next) {
  const adminKey = req.headers['x-admin-secret'];
  if (adminKey && adminKey === process.env.ADMIN_SECRET) {
    req.admin = { email: 'secret-key', role: 'admin' };
    return next();
  }

  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET);
      if (payload?.role === 'admin' && payload?.email) {
        req.admin = { email: payload.email, role: 'admin' };
        return next();
      }
    } catch {
      // fall through to 403
    }
  }

  return res.status(403).json({ error: 'Admin authentication required' });
}
