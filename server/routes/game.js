import express from 'express';
import db, { getWallet, runAtomic } from '../db.js';
import { LOCKOUT_SECONDS, ROOMS } from '../gameEngine.js';
import { requireAuth } from '../middleware/auth.js';

export function createGameRouter(engine) {
  const router = express.Router();

  router.get('/state', (req, res) => {
    res.json({ rooms: engine.getSnapshot() });
  });

  router.get('/history', (req, res) => {
    const room = ROOMS[req.query.room] ? req.query.room : '30s';
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const rows = db
      .prepare(
        `SELECT id, period_id, room, winning_number, color, size, end_time
         FROM rounds WHERE room = ? AND status = 'settled'
         ORDER BY id DESC LIMIT ? OFFSET ?`
      )
      .all(room, limit, offset);

    const total = db
      .prepare("SELECT COUNT(*) as cnt FROM rounds WHERE room = ? AND status = 'settled'")
      .get(room).cnt;

    res.json({ rounds: rows, total });
  });

  router.get('/chart', (req, res) => {
    const room = ROOMS[req.query.room] ? req.query.room : '30s';
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const recent = db
      .prepare(
        `SELECT period_id, winning_number, color, size
         FROM rounds WHERE room = ? AND status = 'settled'
         ORDER BY id DESC LIMIT ? OFFSET ?`
      )
      .all(room, limit, offset);

    const totalRounds = db
      .prepare("SELECT COUNT(*) as cnt FROM rounds WHERE room = ? AND status = 'settled'")
      .get(room).cnt;

    const counts = Array.from({ length: 10 }, () => 0);
    const missing = Array.from({ length: 10 }, () => null);
    const allSettled = db
      .prepare(
        "SELECT period_id, winning_number, color, size FROM rounds WHERE room = ? AND status = 'settled' ORDER BY id DESC LIMIT 100"
      )
      .all(room);

    let bigCount = 0;
    let smallCount = 0;
    let greenCount = 0;
    let redCount = 0;
    let violetCount = 0;

    allSettled.forEach((r, idx) => {
      const n = r.winning_number;
      if (n >= 0 && n <= 9) {
        counts[n] += 1;
        if (missing[n] === null) missing[n] = idx;
      }
      if (r.size === 'big') bigCount += 1;
      else smallCount += 1;
      if (r.color?.includes('green')) greenCount += 1;
      if (r.color?.includes('red')) redCount += 1;
      if (r.color?.includes('violet')) violetCount += 1;
    });

    for (let i = 0; i < 10; i++) {
      if (missing[i] === null) missing[i] = allSettled.length;
    }

    // Current streaks
    let sizeStreak = { value: allSettled[0]?.size || 'big', count: 0 };
    for (const r of allSettled) {
      if (r.size === sizeStreak.value) sizeStreak.count += 1;
      else break;
    }

    const firstBaseColor = allSettled[0]?.color?.includes('green') ? 'green' : 'red';
    let colorStreak = { value: firstBaseColor, count: 0 };
    for (const r of allSettled) {
      if (r.color?.includes(colorStreak.value)) colorStreak.count += 1;
      else break;
    }

    res.json({
      recent,
      total: totalRounds,
      beadRoad: allSettled.slice(0, 48).reverse(),
      frequencies: counts,
      missing,
      sampleSize: allSettled.length,
      summary: {
        bigCount,
        smallCount,
        greenCount,
        redCount,
        violetCount,
        sizeStreak,
        colorStreak,
      },
    });
  });

  router.get('/my-bets', requireAuth, (req, res) => {
    const room = req.query.room;
    const status = req.query.status;
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const conditions = ['b.user_id = ?'];
    const params = [req.user.id];

    if (room && room !== 'all' && ROOMS[room]) {
      conditions.push('b.room = ?');
      params.push(room);
    }
    if (status && ['pending', 'won', 'lost'].includes(status)) {
      conditions.push('b.status = ?');
      params.push(status);
    }

    const where = conditions.join(' AND ');
    const bets = db
      .prepare(
        `SELECT b.*, r.winning_number, r.color as round_color, r.size as round_size
         FROM bets b
         LEFT JOIN rounds r ON b.round_id = r.id
         WHERE ${where}
         ORDER BY b.id DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    const total = db
      .prepare(`SELECT COUNT(*) as cnt FROM bets b WHERE ${where}`)
      .get(...params).cnt;

    res.json({ bets, total });
  });

  router.post('/bet', requireAuth, (req, res) => {
    const { room = '30s', betType, betValue, baseAmountRupees, multiplier = 1 } = req.body || {};

    if (!ROOMS[room]) {
      return res.status(400).json({ error: 'Invalid room' });
    }
    if (!['color', 'number', 'size'].includes(betType)) {
      return res.status(400).json({ error: 'Invalid bet type' });
    }

    const cleanVal = String(betValue).toLowerCase();
    if (betType === 'color' && !['green', 'violet', 'red'].includes(cleanVal)) {
      return res.status(400).json({ error: 'Invalid color selection' });
    }
    if (betType === 'size' && !['big', 'small'].includes(cleanVal)) {
      return res.status(400).json({ error: 'Invalid Big/Small selection' });
    }
    if (betType === 'number' && (!/^[0-9]$/.test(cleanVal))) {
      return res.status(400).json({ error: 'Number must be 0–9' });
    }

    const baseRupees = Number(baseAmountRupees);
    const mult = Number(multiplier);
    if (!Number.isFinite(baseRupees) || baseRupees < 1) {
      return res.status(400).json({ error: 'Base stake must be at least ₹1' });
    }
    if (!Number.isInteger(mult) || mult < 1) {
      return res.status(400).json({ error: 'Quantity must be an integer of at least 1' });
    }

    const basePaise = Math.round(baseRupees * 100);
    const totalPaise = Math.round(basePaise * mult);
    const now = Date.now();

    const snapshot = engine.getSnapshot()[room];
    if (!snapshot || snapshot.status !== 'open' || snapshot.remaining <= LOCKOUT_SECONDS) {
      return res.status(400).json({ error: 'Betting is locked for this round. Wait for the next period.' });
    }

    try {
      const result = runAtomic(() => {
        const round = db.prepare('SELECT * FROM rounds WHERE id = ?').get(snapshot.roundId);
        if (!round || round.status !== 'open' || round.end_time - now <= LOCKOUT_SECONDS * 1000) {
          throw new Error('ROUND_LOCKED');
        }

        const wallet = getWallet(req.user.id);
        if (!wallet || !wallet.can_play) {
          throw new Error('DEPOSIT_REQUIRED');
        }
        if (wallet.balance < totalPaise) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        const balanceBefore = wallet.balance;
        const balanceAfter = balanceBefore - totalPaise;

        db.prepare('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ?').run(
          totalPaise,
          now,
          req.user.id
        );

        const betInfo = db
          .prepare(
            `INSERT INTO bets (user_id, round_id, period_id, room, bet_type, bet_value, base_amount, multiplier, total_amount, payout_amount, status, balance_before, balance_after, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending', ?, ?, ?)`
          )
          .run(req.user.id, round.id, round.period_id, room, betType, cleanVal, basePaise, mult, totalPaise, balanceBefore, balanceAfter, now);

        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'bet', ?, 'completed', 'game', ?, ?, ?, ?)`
        ).run(
          req.user.id,
          totalPaise,
          `${round.period_id}-${betInfo.lastInsertRowid}`,
          `Bet on ${room} (${cleanVal.toUpperCase()})`,
          now,
          now
        );

        // Multi-level referral bet commissions (Level 1 = 1.0%, Level 2 = 0.3%)
        const bettor = db.prepare('SELECT referred_by FROM users WHERE id = ?').get(req.user.id);
        if (bettor?.referred_by) {
          const l1Comm = Math.floor(totalPaise * 0.01);
          if (l1Comm > 0) {
            db.prepare(
              `INSERT INTO referral_commissions (referrer_id, referred_user_id, level, source_type, source_amount, commission_amount, claimed, created_at)
               VALUES (?, ?, 1, 'bet_commission', ?, ?, 0, ?)`
            ).run(bettor.referred_by, req.user.id, totalPaise, l1Comm, now);
          }

          const l1User = db.prepare('SELECT referred_by FROM users WHERE id = ?').get(bettor.referred_by);
          if (l1User?.referred_by) {
            const l2Comm = Math.floor(totalPaise * 0.003);
            if (l2Comm > 0) {
              db.prepare(
                `INSERT INTO referral_commissions (referrer_id, referred_user_id, level, source_type, source_amount, commission_amount, claimed, created_at)
                 VALUES (?, ?, 2, 'bet_commission', ?, ?, 0, ?)`
              ).run(l1User.referred_by, req.user.id, totalPaise, l2Comm, now);
            }
          }
        }

        return {
          bet: db.prepare('SELECT * FROM bets WHERE id = ?').get(betInfo.lastInsertRowid),
          wallet: getWallet(req.user.id),
        };
      });

      res.json(result);
    } catch (err) {
      if (err.message === 'ROUND_LOCKED') {
        return res.status(400).json({ error: 'Round locked! Please wait for the next period.' });
      }
      if (err.message === 'DEPOSIT_REQUIRED') {
        return res.status(403).json({
          error: 'Deposit at least ₹999 to unlock betting and play with your ₹10 bonus.',
        });
      }
      if (err.message === 'INSUFFICIENT_BALANCE') {
        return res.status(400).json({ error: 'Insufficient wallet balance. Please deposit funds.' });
      }
      throw err;
    }
  });

  return router;
}
