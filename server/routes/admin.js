import express from 'express';
import db, { getAppSetting, getWallet, grantReferralDepositBonusIfEligible, runAtomic, setAppSetting } from '../db.js';
import { ROOMS, calculatePayout } from '../gameEngine.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

function enrichTransactionPayout(tx) {
  if (tx.type !== 'withdraw') return tx;
  let meta = null;
  try {
    meta = tx.meta_json ? JSON.parse(tx.meta_json) : null;
  } catch {
    meta = null;
  }

  let payout = null;
  if (meta && (meta.upi_id || meta.account_number)) {
    payout = {
      method: meta.method || tx.method,
      label: meta.label || '',
      upi_id: meta.upi_id || null,
      bank_name: meta.bank_name || null,
      account_number: meta.account_number || null,
      ifsc: meta.ifsc || null,
      holder_name: meta.holder_name || null,
    };
  } else if (meta?.accountId) {
    const acc = db
      .prepare('SELECT method, label, upi_id, bank_name, account_number, ifsc, holder_name FROM withdraw_accounts WHERE id = ?')
      .get(Number(meta.accountId));
    if (acc) payout = acc;
  }

  if (!payout && tx.method === 'upi') {
    const match = String(tx.note || '').match(/UPI\s*\(([^)]+)\)/i);
    if (match?.[1]) {
      payout = { method: 'upi', upi_id: match[1].trim(), label: `UPI (${match[1].trim()})` };
    } else {
      const latestAcc = db
        .prepare("SELECT method, label, upi_id FROM withdraw_accounts WHERE user_id = ? AND method = 'upi' ORDER BY id DESC LIMIT 1")
        .get(tx.user_id);
      if (latestAcc) payout = latestAcc;
    }
  } else if (!payout && tx.method === 'bank') {
    const latestBank = db
      .prepare("SELECT method, label, bank_name, account_number, ifsc, holder_name FROM withdraw_accounts WHERE user_id = ? AND method = 'bank' ORDER BY id DESC LIMIT 1")
      .get(tx.user_id);
    if (latestBank) payout = latestBank;
  }

  return { ...tx, payout_details: payout };
}

export function createAdminRouter(engine, rouletteEngine) {
  const router = express.Router();

  router.use(requireAuth, requireAdmin);

  router.get('/overview', (req, res) => {
    const room = ROOMS[req.query.room] ? req.query.room : '30s';
    const snapshot = engine.getSnapshot()[room];
    const nextResult = engine.ensureScheduledResult(room);

    // Current round bets
    const roundBets = snapshot
      ? db
          .prepare(
            `SELECT b.*, u.username
             FROM bets b
             JOIN users u ON b.user_id = u.id
             WHERE b.round_id = ?
             ORDER BY b.id DESC`
          )
          .all(snapshot.roundId)
      : [];

    const exposure = {
      totalBets: roundBets.length,
      totalStaked: 0,
      projectedPayout: 0,
      projectedNet: 0,
      colors: { green: 0, violet: 0, red: 0 },
      sizes: { big: 0, small: 0 },
      numbers: Array.from({ length: 10 }, () => 0),
    };

    for (const b of roundBets) {
      exposure.totalStaked += b.total_amount;
      if (b.bet_type === 'color' && exposure.colors[b.bet_value] !== undefined) {
        exposure.colors[b.bet_value] += b.total_amount;
      } else if (b.bet_type === 'size' && exposure.sizes[b.bet_value] !== undefined) {
        exposure.sizes[b.bet_value] += b.total_amount;
      } else if (b.bet_type === 'number') {
        const idx = Number(b.bet_value);
        if (idx >= 0 && idx <= 9) exposure.numbers[idx] += b.total_amount;
      }

      if (nextResult) {
        exposure.projectedPayout += calculatePayout(
          b.bet_type,
          b.bet_value,
          b.total_amount,
          nextResult.number
        );
      }
    }
    exposure.projectedNet = exposure.totalStaked - exposure.projectedPayout;

    // Platform-wide stats
    const totalUsers = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
    const txAgg = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'deposit' AND status = 'completed' AND method != 'sandbox' AND method != 'checkin' AND method NOT LIKE 'vip_%' THEN amount ELSE 0 END), 0) AS real_deposited,
          COALESCE(SUM(CASE WHEN type = 'deposit' AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_deposited,
          COALESCE(SUM(CASE WHEN type = 'withdraw' AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_withdrawn,
          COALESCE(SUM(CASE WHEN type = 'bet' THEN amount ELSE 0 END), 0) AS total_wagered,
          COALESCE(SUM(CASE WHEN type = 'win' THEN amount ELSE 0 END), 0) AS total_won,
          COALESCE(SUM(CASE WHEN type IN ('deposit', 'withdraw') AND status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_requests
         FROM transactions`
      )
      .get();

    const activeBetsAllRooms = db
      .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(total_amount), 0) AS staked FROM bets WHERE status = 'pending'")
      .get();

    const pendingTransactions = db
      .prepare(
        `SELECT t.*, u.username, u.contact
         FROM transactions t
         JOIN users u ON t.user_id = u.id
         WHERE t.type IN ('deposit', 'withdraw')
         ORDER BY CASE WHEN t.status = 'pending' THEN 0 ELSE 1 END, t.id DESC
         LIMIT 40`
      )
      .all()
      .map(enrichTransactionPayout);

    const usersListRaw = db
      .prepare(
        `SELECT u.id, u.username, u.contact, u.role, u.created_at, COALESCE(u.extra_wager_paise, 0) AS extra_wager_paise,
          w.balance, w.locked_balance, w.updated_at,
          COALESCE((SELECT SUM(amount) FROM transactions WHERE user_id = u.id AND type = 'deposit' AND status = 'completed' AND method NOT IN ('checkin','sandbox','vip_levelup','vip_monthly','vip_rebate','referral')), 0) AS total_deposited,
          COALESCE((SELECT SUM(amount) FROM transactions WHERE user_id = u.id AND type = 'bet'), 0) AS total_wagered
         FROM users u
         JOIN wallets w ON u.id = w.user_id
         ORDER BY w.balance DESC, u.id ASC`
      )
      .all();

    const usersList = usersListRaw.map((u) => {
      const requiredWager = Math.max(0, (u.total_deposited || 0) + (u.extra_wager_paise || 0));
      const remainingWager = Math.max(0, requiredWager - (u.total_wagered || 0));
      return {
        ...u,
        required_wager: requiredWager,
        remaining_wager: remainingWager,
      };
    });

    const miniAgg = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN method IN ('mines','card_flip','limbo','coin','penalty','scratch','chests','roulette') AND type = 'bet' THEN amount ELSE 0 END), 0) AS all_wagered,
          COALESCE(SUM(CASE WHEN method IN ('mines','card_flip','limbo','coin','penalty','scratch','chests','roulette') AND type = 'win' THEN amount ELSE 0 END), 0) AS all_won,
          COALESCE(SUM(CASE WHEN method = 'mines' AND type = 'bet' THEN amount ELSE 0 END), 0) AS mines_wagered,
          COALESCE(SUM(CASE WHEN method = 'mines' AND type = 'win' THEN amount ELSE 0 END), 0) AS mines_won,
          COALESCE(SUM(CASE WHEN method = 'card_flip' AND type = 'bet' THEN amount ELSE 0 END), 0) AS flip_wagered,
          COALESCE(SUM(CASE WHEN method = 'card_flip' AND type = 'win' THEN amount ELSE 0 END), 0) AS flip_won,
          COALESCE(SUM(CASE WHEN method = 'lucky_spin' AND type = 'deposit' THEN amount ELSE 0 END), 0) AS spin_given
         FROM transactions`
      )
      .get();

    const rSnap = rouletteEngine?.getSnapshot();
    const rNext = rouletteEngine?.ensureScheduledSlot();
    const rBets = rSnap
      ? db
          .prepare(
            `SELECT rb.*, u.username FROM roulette_bets rb JOIN users u ON rb.user_id = u.id WHERE rb.round_id = ? ORDER BY rb.id DESC`
          )
          .all(rSnap.roundId)
      : [];

    res.json({
      room,
      snapshot,
      nextResult,
      exposure,
      roundBets,
      users: usersList,
      miniGames: {
        mode: getAppSetting('minigames_mode', 'fair'),
        nextSpinPrize: getAppSetting('next_spin_prize', 'auto'),
        allWagered: miniAgg.all_wagered,
        allWon: miniAgg.all_won,
        minesWagered: miniAgg.mines_wagered,
        minesWon: miniAgg.mines_won,
        flipWagered: miniAgg.flip_wagered,
        flipWon: miniAgg.flip_won,
        spinGiven: miniAgg.spin_given,
      },
      miniRoulette: {
        snapshot: rSnap,
        nextSlot: rNext,
        roundBets: rBets,
      },
      platformStats: {
        totalUsers,
        totalDeposited: txAgg.total_deposited,
        totalWithdrawn: txAgg.total_withdrawn,
        totalWagered: txAgg.total_wagered,
        totalWon: txAgg.total_won,
        houseProfit: txAgg.total_wagered - txAgg.total_won,
        pendingRequests: txAgg.pending_requests,
        activeBetsCount: activeBetsAllRooms.cnt,
        activeBetsStaked: activeBetsAllRooms.staked,
      },
      pendingTransactions,
    });
  });

  router.post('/minigames/settings', (req, res) => {
    const { mode, nextSpinPrize } = req.body || {};
    if (mode && ['fair', 'house_protect', 'high_reward'].includes(mode)) {
      setAppSetting('minigames_mode', mode);
    }
    if (nextSpinPrize !== undefined) {
      const allowed = ['auto', '0', '1000', '2000', '5000', '10000', '15000', '25000', '50000'];
      if (allowed.includes(String(nextSpinPrize))) {
        setAppSetting('next_spin_prize', String(nextSpinPrize));
      }
    }
    res.json({
      mode: getAppSetting('minigames_mode', 'fair'),
      nextSpinPrize: getAppSetting('next_spin_prize', 'auto'),
    });
  });

  router.post('/roulette/next-slot', (req, res) => {
    if (!rouletteEngine) return res.status(400).json({ error: 'Roulette engine unavailable' });
    const { slot, randomize = false } = req.body || {};
    const updated = randomize ? rouletteEngine.randomizeNextSlot() : rouletteEngine.setNextSlot(slot);
    if (!updated) return res.status(400).json({ error: 'Slot must be an integer 0–14' });
    res.json({ nextSlot: updated });
  });

  router.post('/minigames/grant-spin', (req, res) => {
    const cleanUser = String(req.body?.username || '').trim().toLowerCase();
    const spins = Number(req.body?.spins);
    if (!cleanUser || !Number.isInteger(spins) || spins < 1 || spins > 50) {
      return res.status(400).json({ error: 'Valid username and 1–50 spins required' });
    }
    const target = db.prepare('SELECT id, username FROM users WHERE username = ?').get(cleanUser);
    if (!target) {
      return res.status(404).json({ error: 'Player not found' });
    }
    db.prepare('UPDATE users SET bonus_spins = bonus_spins + ? WHERE id = ?').run(spins, target.id);
    res.json({ username: target.username, granted: spins });
  });

  router.get('/users/:userId/bets', (req, res) => {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    const targetUser = db
      .prepare(
        `SELECT u.id, u.username, u.contact, u.role, u.created_at, w.balance, w.locked_balance
         FROM users u
         JOIN wallets w ON u.id = w.user_id
         WHERE u.id = ?`
      )
      .get(userId);

    if (!targetUser) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const room = ROOMS[req.query.room] ? req.query.room : 'all';
    const status = ['won', 'lost', 'pending'].includes(req.query.status) ? req.query.status : 'all';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 25));
    const offset = (page - 1) * limit;

    const conditions = ['b.user_id = ?'];
    const params = [userId];
    if (room !== 'all') {
      conditions.push('b.room = ?');
      params.push(room);
    }
    if (status !== 'all') {
      conditions.push('b.status = ?');
      params.push(status);
    }
    const whereClause = conditions.join(' AND ');

    const summary = db
      .prepare(
        `SELECT
          COUNT(*) AS totalBets,
          COALESCE(SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END), 0) AS wonBets,
          COALESCE(SUM(CASE WHEN status = 'lost' THEN 1 ELSE 0 END), 0) AS lostBets,
          COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingBets,
          COALESCE(SUM(total_amount), 0) AS totalStaked,
          COALESCE(SUM(payout_amount), 0) AS totalPayout
         FROM bets
         WHERE user_id = ?`
      )
      .get(userId);

    const total = db
      .prepare(`SELECT COUNT(*) AS cnt FROM bets b WHERE ${whereClause}`)
      .get(...params).cnt;

    const betsRaw = db
      .prepare(
        `SELECT b.*, r.winning_number, r.color AS winning_color, r.size AS winning_size
         FROM bets b
         LEFT JOIN rounds r ON b.round_id = r.id
         WHERE ${whereClause}
         ORDER BY b.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    // Reconstruct wallet balance at the time of each transaction for historical & settled bets
    const allTxsDesc = db
      .prepare(
        `SELECT id, type, amount, status, reference_id, created_at
         FROM transactions
         WHERE user_id = ?
         ORDER BY id DESC`
      )
      .all(userId);

    const betSnapByRef = new Map();
    const winSnapByRef = new Map();
    let runningBal = targetUser.balance;

    for (const tx of allTxsDesc) {
      let delta = 0;
      if (tx.status === 'completed' && (tx.type === 'deposit' || tx.type === 'win' || tx.type === 'refund')) {
        delta = tx.amount;
      } else if (
        tx.type === 'bet' ||
        (tx.type === 'withdraw' && (tx.status === 'completed' || tx.status === 'pending'))
      ) {
        delta = -tx.amount;
      }

      const balAfter = runningBal;
      const balBefore = runningBal - delta;
      runningBal = balBefore;

      if (tx.type === 'bet' && tx.reference_id) {
        betSnapByRef.set(tx.reference_id, { before: balBefore, after: balAfter });
      } else if (tx.type === 'win' && tx.reference_id) {
        winSnapByRef.set(tx.reference_id, { before: balBefore, after: balAfter });
      }
    }

    const bets = betsRaw.map((b) => {
      const refKey = `${b.period_id}-${b.id}`;
      const recon = betSnapByRef.get(refKey);
      const winRecon = winSnapByRef.get(refKey);
      return {
        ...b,
        balance_before: b.balance_before ?? recon?.before ?? null,
        balance_after: b.balance_after ?? recon?.after ?? null,
        balance_after_win: winRecon?.after ?? null,
      };
    });

    res.json({
      user: targetUser,
      summary: {
        ...summary,
        netProfit: (summary.totalPayout || 0) - (summary.totalStaked || 0),
      },
      bets,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  });

  router.post('/next-result', (req, res) => {
    const { room = '30s', number, randomize = false } = req.body || {};
    if (!ROOMS[room]) {
      return res.status(400).json({ error: 'Invalid room' });
    }

    const updated = randomize
      ? engine.randomizeNextResult(room)
      : engine.setNextResult(room, number);

    if (!updated) {
      return res.status(400).json({ error: 'Number must be an integer from 0 to 9' });
    }

    res.json({ room, nextResult: updated });
  });

  router.post('/wallet-adjust', (req, res) => {
    const { username, action, amountInRupees, note } = req.body || {};
    const rupees = Number(amountInRupees);
    if (!username || !['credit', 'debit'].includes(action)) {
      return res.status(400).json({ error: 'Username and valid action (credit/debit) are required' });
    }
    if (!Number.isFinite(rupees) || rupees < 1 || rupees > 1000000) {
      return res.status(400).json({ error: 'Amount must be between ₹1 and ₹10,00,000' });
    }

    const cleanUser = String(username).trim().toLowerCase();
    const target = db.prepare('SELECT id, username FROM users WHERE username = ?').get(cleanUser);
    if (!target) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const amountPaise = Math.round(rupees * 100);
    const now = Date.now();
    const txType = action === 'credit' ? 'deposit' : 'withdraw';
    const ref = `ADM-${action.toUpperCase()}-${now}`;

    try {
      const updatedWallet = runAtomic(() => {
        const wallet = db.prepare('SELECT balance FROM wallets WHERE user_id = ?').get(target.id);
        if (!wallet) throw new Error('WALLET_MISSING');
        if (action === 'debit' && wallet.balance < amountPaise) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        const delta = action === 'credit' ? amountPaise : -amountPaise;
        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          delta,
          now,
          target.id
        );

        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, ?, ?, 'completed', 'admin', ?, ?, ?, ?)`
        ).run(
          target.id,
          txType,
          amountPaise,
          ref,
          note ? String(note).trim() : `Admin ${action} by @${req.user.username}`,
          now,
          now
        );

        if (action === 'credit') {
          grantReferralDepositBonusIfEligible(target.id, now);
        }

        return db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(target.id);
      });

      res.json({ username: target.username, wallet: updatedWallet });
    } catch (err) {
      if (err.message === 'INSUFFICIENT_BALANCE') {
        return res.status(400).json({ error: 'Player has insufficient balance for this debit' });
      }
      throw err;
    }
  });

  router.post('/wager-adjust', (req, res) => {
    const { username, action = 'add', amountInRupees } = req.body || {};
    if (!username || !['add', 'clear'].includes(action)) {
      return res.status(400).json({ error: 'Username and valid action (add/clear) are required' });
    }

    const rupees = Number(amountInRupees);
    if (action === 'add' && (!Number.isFinite(rupees) || rupees < 1 || rupees > 10000000)) {
      return res.status(400).json({ error: 'Wager amount must be between ₹1 and ₹1,00,00,000' });
    }

    const cleanUser = String(username).trim().toLowerCase();
    const target = db.prepare('SELECT id, username, COALESCE(extra_wager_paise, 0) AS extra_wager_paise FROM users WHERE username = ?').get(cleanUser);
    if (!target) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const updatedWallet = runAtomic(() => {
      const realDepositedPaise = db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS total
           FROM transactions
           WHERE user_id = ? AND type = 'deposit' AND status = 'completed'
             AND method NOT IN ('checkin', 'sandbox', 'vip_levelup', 'vip_monthly', 'vip_rebate', 'referral')`
        )
        .get(target.id).total;

      const totalWageredPaise = db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND type = 'bet'")
        .get(target.id).total;

      let nextExtraPaise = 0;
      if (action === 'add') {
        const addPaise = Math.round(rupees * 100);
        const baseExtra = Math.max(Number(target.extra_wager_paise || 0), totalWageredPaise - realDepositedPaise);
        nextExtraPaise = baseExtra + addPaise;
      } else {
        nextExtraPaise = Math.min(0, totalWageredPaise - realDepositedPaise);
      }

      db.prepare('UPDATE users SET extra_wager_paise = ? WHERE id = ?').run(nextExtraPaise, target.id);
      return getWallet(target.id);
    });

    res.json({ username: target.username, wallet: updatedWallet });
  });

  router.get('/pending', (req, res) => {
    const rows = db
      .prepare(
        `SELECT t.*, u.username, u.contact
         FROM transactions t
         JOIN users u ON t.user_id = u.id
         WHERE t.type IN ('deposit', 'withdraw')
         ORDER BY CASE WHEN t.status = 'pending' THEN 0 ELSE 1 END, t.id DESC
         LIMIT 60`
      )
      .all();

    res.json({ transactions: rows });
  });

  router.post('/transactions/:id/approve', (req, res) => {
    const txId = Number(req.params.id);
    const now = Date.now();

    try {
      const updated = runAtomic(() => {
        const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
        if (!tx) throw new Error('NOT_FOUND');
        if (tx.status !== 'pending') throw new Error('ALREADY_PROCESSED');

        if (tx.type === 'deposit') {
          db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
            tx.amount,
            now,
            tx.user_id
          );
        } else if (tx.type === 'withdraw') {
          db.prepare(
            'UPDATE wallets SET locked_balance = MAX(0, locked_balance - ?), updated_at = ? WHERE user_id = ?'
          ).run(tx.amount, now, tx.user_id);
        }

        db.prepare("UPDATE transactions SET status = 'completed', updated_at = ? WHERE id = ?").run(now, txId);
        if (tx.type === 'deposit') {
          grantReferralDepositBonusIfEligible(tx.user_id, now);
        }
        return db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
      });

      res.json({ transaction: updated });
    } catch (err) {
      if (err.message === 'NOT_FOUND') return res.status(404).json({ error: 'Transaction not found' });
      if (err.message === 'ALREADY_PROCESSED') return res.status(400).json({ error: 'Transaction already processed' });
      throw err;
    }
  });

  router.post('/transactions/:id/reject', (req, res) => {
    const txId = Number(req.params.id);
    const now = Date.now();

    try {
      const updated = runAtomic(() => {
        const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
        if (!tx) throw new Error('NOT_FOUND');
        if (tx.status !== 'pending') throw new Error('ALREADY_PROCESSED');

        if (tx.type === 'withdraw') {
          db.prepare(
            'UPDATE wallets SET balance = balance + ?, locked_balance = MAX(0, locked_balance - ?), updated_at = ? WHERE user_id = ?'
          ).run(tx.amount, tx.amount, now, tx.user_id);
        }

        db.prepare("UPDATE transactions SET status = 'rejected', updated_at = ? WHERE id = ?").run(now, txId);
        return db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
      });

      res.json({ transaction: updated });
    } catch (err) {
      if (err.message === 'NOT_FOUND') return res.status(404).json({ error: 'Transaction not found' });
      if (err.message === 'ALREADY_PROCESSED') return res.status(400).json({ error: 'Transaction already processed' });
      throw err;
    }
  });

  return router;
}
