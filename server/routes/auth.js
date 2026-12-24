import express from 'express';
import bcrypt from 'bcryptjs';
import db, { generateReferralCode, getWallet, runAtomic } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = express.Router();

router.post('/register', (req, res) => {
  const { username, contact, password, referralCode } = req.body || {};
  if (!username || !contact || !password) {
    return res.status(400).json({ error: 'Username, contact, and password are required' });
  }
  const cleanUsername = String(username).trim().toLowerCase();
  const cleanContact = String(contact).trim().toLowerCase();
  if (cleanUsername.length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const exists = db
    .prepare('SELECT id FROM users WHERE username = ? OR contact = ?')
    .get(cleanUsername, cleanContact);
  if (exists) {
    return res.status(409).json({ error: 'Username or contact already registered' });
  }

  let referredBy = null;
  if (referralCode && String(referralCode).trim()) {
    const cleanRef = String(referralCode).trim().toUpperCase();
    const referrer = db.prepare('SELECT id FROM users WHERE referral_code = ?').get(cleanRef);
    if (referrer) {
      referredBy = referrer.id;
    }
  }

  const now = Date.now();
  const hash = bcrypt.hashSync(String(password), 10);
  const bonusPaise = referredBy ? 10000 : 1000; // ₹100 welcome credit when invited, ₹10 standard
  const myReferralCode = generateReferralCode();

  const user = runAtomic(() => {
    const info = db
      .prepare(
        'INSERT INTO users (username, contact, password_hash, role, referral_code, referred_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(cleanUsername, cleanContact, hash, 'user', myReferralCode, referredBy, now);
    const userId = info.lastInsertRowid;
    db.prepare('INSERT INTO wallets (user_id, balance, locked_balance, updated_at) VALUES (?, ?, 0, ?)').run(
      userId,
      bonusPaise,
      now
    );
    db.prepare(
      `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
       VALUES (?, 'deposit', ?, 'completed', 'sandbox', ?, 'Signup welcome bonus', ?, ?)`
    ).run(userId, bonusPaise, `BONUS-${userId}`, now, now);

    return { id: userId, username: cleanUsername, contact: cleanContact, role: 'user', referral_code: myReferralCode };
  });

  const token = signToken(user);
  res.json({ token, user, wallet: getWallet(user.id) });
});

router.post('/login', (req, res) => {
  const { identifier, password } = req.body || {};
  if (!identifier || !password) {
    return res.status(400).json({ error: 'Username/contact and password are required' });
  }
  const clean = String(identifier).trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE username = ? OR contact = ?').get(clean, clean);
  if (!row || !bcrypt.compareSync(String(password), row.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const user = {
    id: row.id,
    username: row.username,
    contact: row.contact,
    role: row.role,
    referral_code: row.referral_code,
  };
  const token = signToken(user);
  res.json({ token, user, wallet: getWallet(user.id) });
});

router.post('/demo', (req, res) => {
  const role = req.body?.asAdmin ? 'admin' : 'user';
  const username = role === 'admin' ? 'admin' : 'demo';
  const row = db.prepare('SELECT id, username, contact, role FROM users WHERE username = ?').get(username);
  if (!row) return res.status(404).json({ error: 'Demo account unavailable' });

  const token = signToken(row);
  res.json({ token, user: row, wallet: getWallet(row.id) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user, wallet: getWallet(req.user.id) });
});

export default router;
