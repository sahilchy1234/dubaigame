import express from 'express';
import crypto from 'crypto';
import db, {
  getAppSetting,
  getWallet,
  recordBetCommissions,
  runAtomic,
  setAppSetting,
} from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

export const SPIN_SLICES = [
  { index: 0, label: '₹10', paise: 1000, weightFair: 28, weightProtect: 30, weightHigh: 15 },
  { index: 1, label: '₹50', paise: 5000, weightFair: 14, weightProtect: 6, weightHigh: 22 },
  { index: 2, label: 'Try Again', paise: 0, weightFair: 22, weightProtect: 40, weightHigh: 8 },
  { index: 3, label: '₹20', paise: 2000, weightFair: 20, weightProtect: 18, weightHigh: 16 },
  { index: 4, label: '₹100', paise: 10000, weightFair: 8, weightProtect: 4, weightHigh: 18 },
  { index: 5, label: '₹250', paise: 25000, weightFair: 4, weightProtect: 1, weightHigh: 11 },
  { index: 6, label: '₹150', paise: 15000, weightFair: 3, weightProtect: 1, weightHigh: 6 },
  { index: 7, label: '₹500', paise: 50000, weightFair: 1, weightProtect: 0, weightHigh: 4 },
];

function getTodayStartTs() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

function getSpinAvailability(userId) {
  const todayStart = getTodayStartTs();
  const usedFreeToday = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM spin_logs WHERE user_id = ? AND spin_type = 'free_daily' AND created_at >= ?"
    )
    .get(userId, todayStart).cnt;

  const realDepositedPaise = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'deposit' AND status = 'completed'
         AND method NOT IN ('checkin', 'sandbox', 'vip_levelup', 'vip_monthly', 'vip_rebate', 'referral', 'lucky_spin')`
    )
    .get(userId).total;

  const userRow = db.prepare('SELECT bonus_spins FROM users WHERE id = ?').get(userId);
  const usedDepositSpins = db
    .prepare("SELECT COUNT(*) AS cnt FROM spin_logs WHERE user_id = ? AND spin_type = 'deposit_bonus'")
    .get(userId).cnt;

  const earnedDepositSpins = Math.floor(realDepositedPaise / 99900) + (userRow?.bonus_spins || 0);
  const depositSpinsAvailable = Math.max(0, earnedDepositSpins - usedDepositSpins);
  const freeDailyAvailable = usedFreeToday === 0 ? 1 : 0;

  const history = db
    .prepare('SELECT id, spin_type, prize_paise, prize_label, created_at FROM spin_logs WHERE user_id = ? ORDER BY id DESC LIMIT 12')
    .all(userId);

  return {
    freeDailyAvailable,
    depositSpinsAvailable,
    totalSpinsLeft: freeDailyAvailable + depositSpinsAvailable,
    slices: SPIN_SLICES.map(({ index, label, paise }) => ({ index, label, paise })),
    history,
  };
}

function pickWeightedSlice(mode) {
  const key =
    mode === 'house_protect'
      ? 'weightProtect'
      : mode === 'high_reward'
      ? 'weightHigh'
      : 'weightFair';

  const totalWeight = SPIN_SLICES.reduce((s, item) => s + item[key], 0);
  let roll = crypto.randomInt(0, totalWeight);
  for (const item of SPIN_SLICES) {
    roll -= item[key];
    if (roll < 0) return item;
  }
  return SPIN_SLICES[0];
}

// ==================== LUCKY SPIN WHEEL ====================
router.get('/spin/status', (req, res) => {
  res.json({ spin: getSpinAvailability(req.user.id) });
});

router.post('/spin/play', (req, res) => {
  const uid = req.user.id;
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const avail = getSpinAvailability(uid);
      if (avail.totalSpinsLeft <= 0) {
        throw new Error('NO_SPINS');
      }

      const spinType = avail.freeDailyAvailable > 0 ? 'free_daily' : 'deposit_bonus';
      const overrideVal = getAppSetting('next_spin_prize', 'auto');
      let chosen = null;

      if (overrideVal !== 'auto') {
        const targetPaise = Number(overrideVal);
        chosen = SPIN_SLICES.find((s) => s.paise === targetPaise) || null;
        setAppSetting('next_spin_prize', 'auto');
      }

      if (!chosen) {
        const mode = getAppSetting('minigames_mode', 'fair');
        chosen = pickWeightedSlice(mode);
      }

      db.prepare(
        `INSERT INTO spin_logs (user_id, spin_type, prize_paise, prize_label, created_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(uid, spinType, chosen.paise, chosen.label, now);

      if (chosen.paise > 0) {
        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          chosen.paise,
          now,
          uid
        );
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'deposit', ?, 'completed', 'lucky_spin', ?, ?, ?, ?)`
        ).run(
          uid,
          chosen.paise,
          `SPIN-${uid}-${now}`,
          `Lucky Spin Win (${chosen.label})`,
          now,
          now
        );
      }

      return {
        sliceIndex: chosen.index,
        prizePaise: chosen.paise,
        prizeLabel: chosen.label,
        spinType,
        wallet: getWallet(uid),
        spin: getSpinAvailability(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'NO_SPINS') {
      return res.status(400).json({
        error: 'No spins remaining today. Deposit ₹999 to earn +1 bonus spin!',
      });
    }
    throw err;
  }
});

// ==================== DUBAI MINES (5x5 GRID) ====================
function computeMinesMultiplier(mineCount, revealedCount) {
  if (revealedCount <= 0) return 1;
  let prob = 1;
  for (let i = 0; i < revealedCount; i++) {
    prob *= (25 - mineCount - i) / (25 - i);
  }
  const mult = 0.97 / prob;
  return Math.max(1.01, Math.round(mult * 100) / 100);
}

function generateMinesPositions(count) {
  const pool = Array.from({ length: 25 }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function formatPublicMinesGame(row, includeMines = false) {
  if (!row) return null;
  const revealed = JSON.parse(row.revealed_json || '[]');
  const mines = JSON.parse(row.mines_json || '[]');
  return {
    id: row.id,
    stake_paise: row.stake_paise,
    mine_count: row.mine_count,
    revealed,
    current_multiplier: row.current_multiplier,
    next_multiplier:
      row.status === 'active'
        ? computeMinesMultiplier(row.mine_count, revealed.length + 1)
        : row.current_multiplier,
    potential_payout:
      row.status === 'active'
        ? Math.round(row.stake_paise * row.current_multiplier)
        : row.payout_paise,
    payout_paise: row.payout_paise,
    status: row.status,
    mines: includeMines || row.status !== 'active' ? mines : undefined,
    created_at: row.created_at,
  };
}

router.get('/mines/state', (req, res) => {
  const active = db
    .prepare("SELECT * FROM mines_games WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1")
    .get(req.user.id);
  const recent = db
    .prepare(
      "SELECT id, stake_paise, mine_count, current_multiplier, payout_paise, status, created_at FROM mines_games WHERE user_id = ? AND status != 'active' ORDER BY id DESC LIMIT 10"
    )
    .all(req.user.id);

  res.json({
    activeGame: formatPublicMinesGame(active, false),
    recentGames: recent,
  });
});

router.post('/mines/start', (req, res) => {
  const uid = req.user.id;
  const stakeRupees = Number(req.body?.stakeRupees);
  const mineCount = Number(req.body?.mineCount);

  if (!Number.isFinite(stakeRupees) || stakeRupees < 1) {
    return res.status(400).json({ error: 'Minimum stake is ₹1' });
  }
  if (![1, 3, 5, 10].includes(mineCount)) {
    return res.status(400).json({ error: 'Select 1, 3, 5, or 10 mines' });
  }

  const stakePaise = Math.round(stakeRupees * 100);
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const existing = db
        .prepare("SELECT id FROM mines_games WHERE user_id = ? AND status = 'active' LIMIT 1")
        .get(uid);
      if (existing) {
        throw new Error('ACTIVE_GAME_EXISTS');
      }

      const wallet = getWallet(uid);
      if (!wallet || !wallet.can_play) {
        throw new Error('DEPOSIT_REQUIRED');
      }
      if (wallet.balance < stakePaise) {
        throw new Error('INSUFFICIENT_BALANCE');
      }

      db.prepare('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ?').run(
        stakePaise,
        now,
        uid
      );

      const mines = generateMinesPositions(mineCount);
      const info = db
        .prepare(
          `INSERT INTO mines_games (user_id, stake_paise, mine_count, mines_json, revealed_json, current_multiplier, payout_paise, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, '[]', 1, 0, 'active', ?, ?)`
        )
        .run(uid, stakePaise, mineCount, JSON.stringify(mines), now, now);

      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'bet', ?, 'completed', 'mines', ?, ?, ?, ?)`
      ).run(
        uid,
        stakePaise,
        `MINES-${info.lastInsertRowid}`,
        `Dubai Mines (${mineCount} mines)`,
        now,
        now
      );

      recordBetCommissions(uid, stakePaise, now);

      const created = db.prepare('SELECT * FROM mines_games WHERE id = ?').get(info.lastInsertRowid);
      return {
        game: formatPublicMinesGame(created, false),
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'ACTIVE_GAME_EXISTS') {
      return res.status(400).json({ error: 'Finish or cash out your active Mines board first' });
    }
    if (err.message === 'DEPOSIT_REQUIRED') {
      return res.status(403).json({ error: 'Deposit at least ₹999 to unlock mini-games' });
    }
    if (err.message === 'INSUFFICIENT_BALANCE') {
      return res.status(400).json({ error: 'Insufficient wallet balance' });
    }
    throw err;
  }
});

router.post('/mines/reveal', (req, res) => {
  const uid = req.user.id;
  const gameId = Number(req.body?.gameId);
  const tile = Number(req.body?.tileIndex);

  if (!Number.isInteger(tile) || tile < 0 || tile > 24) {
    return res.status(400).json({ error: 'Invalid tile selection' });
  }

  const now = Date.now();
  try {
    const result = runAtomic(() => {
      const game = db
        .prepare("SELECT * FROM mines_games WHERE id = ? AND user_id = ? AND status = 'active'")
        .get(gameId, uid);
      if (!game) throw new Error('GAME_NOT_ACTIVE');

      const revealed = JSON.parse(game.revealed_json || '[]');
      let mines = JSON.parse(game.mines_json || '[]');
      if (revealed.includes(tile)) throw new Error('ALREADY_REVEALED');

      // House-protect mode optionally relocates a mine if unrealized payout grows large
      const mode = getAppSetting('minigames_mode', 'fair');
      const nextMult = computeMinesMultiplier(game.mine_count, revealed.length + 1);
      const nextPayout = Math.round(game.stake_paise * nextMult);
      if (mode === 'house_protect' && !mines.includes(tile) && nextPayout >= 250000) {
        const unrevealedMineIdx = mines.findIndex((m) => !revealed.includes(m));
        if (unrevealedMineIdx !== -1) {
          mines[unrevealedMineIdx] = tile;
          db.prepare('UPDATE mines_games SET mines_json = ? WHERE id = ?').run(JSON.stringify(mines), game.id);
        }
      }

      if (mines.includes(tile)) {
        db.prepare(
          "UPDATE mines_games SET status = 'lost', updated_at = ? WHERE id = ?"
        ).run(now, game.id);
        const lostGame = db.prepare('SELECT * FROM mines_games WHERE id = ?').get(game.id);
        return {
          hitMine: true,
          tileIndex: tile,
          game: formatPublicMinesGame(lostGame, true),
          wallet: getWallet(uid),
        };
      }

      const nextRevealed = [...revealed, tile];
      const maxSafe = 25 - game.mine_count;

      if (nextRevealed.length >= maxSafe) {
        // Cleared full board -> auto-cashout
        const payout = Math.round(game.stake_paise * nextMult);
        db.prepare(
          `UPDATE mines_games SET revealed_json = ?, current_multiplier = ?, payout_paise = ?, status = 'won', updated_at = ? WHERE id = ?`
        ).run(JSON.stringify(nextRevealed), nextMult, payout, now, game.id);

        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          payout,
          now,
          uid
        );
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'win', ?, 'completed', 'mines', ?, ?, ?, ?)`
        ).run(uid, payout, `MINES-${game.id}`, `Dubai Mines Clear (${nextMult}x)`, now, now);

        const wonGame = db.prepare('SELECT * FROM mines_games WHERE id = ?').get(game.id);
        return {
          hitMine: false,
          autoCashedOut: true,
          tileIndex: tile,
          game: formatPublicMinesGame(wonGame, true),
          wallet: getWallet(uid),
        };
      }

      db.prepare(
        `UPDATE mines_games SET revealed_json = ?, current_multiplier = ?, updated_at = ? WHERE id = ?`
      ).run(JSON.stringify(nextRevealed), nextMult, now, game.id);

      const updatedGame = db.prepare('SELECT * FROM mines_games WHERE id = ?').get(game.id);
      return {
        hitMine: false,
        autoCashedOut: false,
        tileIndex: tile,
        game: formatPublicMinesGame(updatedGame, false),
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'GAME_NOT_ACTIVE') {
      return res.status(400).json({ error: 'No active Mines game found' });
    }
    if (err.message === 'ALREADY_REVEALED') {
      return res.status(400).json({ error: 'Tile already opened' });
    }
    throw err;
  }
});

router.post('/mines/cashout', (req, res) => {
  const uid = req.user.id;
  const gameId = Number(req.body?.gameId);
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const game = db
        .prepare("SELECT * FROM mines_games WHERE id = ? AND user_id = ? AND status = 'active'")
        .get(gameId, uid);
      if (!game) throw new Error('GAME_NOT_ACTIVE');

      const revealed = JSON.parse(game.revealed_json || '[]');
      if (revealed.length === 0) throw new Error('NO_TILES_REVEALED');

      const payout = Math.round(game.stake_paise * game.current_multiplier);
      db.prepare(
        "UPDATE mines_games SET payout_paise = ?, status = 'won', updated_at = ? WHERE id = ?"
      ).run(payout, now, game.id);

      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        payout,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'win', ?, 'completed', 'mines', ?, ?, ?, ?)`
      ).run(
        uid,
        payout,
        `MINES-${game.id}`,
        `Dubai Mines Cashout (${game.current_multiplier}x)`,
        now,
        now
      );

      const settled = db.prepare('SELECT * FROM mines_games WHERE id = ?').get(game.id);
      return {
        payoutPaise: payout,
        game: formatPublicMinesGame(settled, true),
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'GAME_NOT_ACTIVE') {
      return res.status(400).json({ error: 'No active game to cash out' });
    }
    if (err.message === 'NO_TILES_REVEALED') {
      return res.status(400).json({ error: 'Open at least 1 diamond before cashing out' });
    }
    throw err;
  }
});

// ==================== FAST CARD FLIP ====================
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = [
  { key: 'hearts', symbol: '♥', color: 'red' },
  { key: 'diamonds', symbol: '♦', color: 'red' },
  { key: 'spades', symbol: '♠', color: 'black' },
  { key: 'clubs', symbol: '♣', color: 'black' },
];

router.post('/flip', (req, res) => {
  const uid = req.user.id;
  const pick = String(req.body?.pick || '').toLowerCase();
  const stakeRupees = Number(req.body?.stakeRupees);

  if (!['red', 'black', 'ace'].includes(pick)) {
    return res.status(400).json({ error: 'Choose Red, Black, or Golden Ace' });
  }
  if (!Number.isFinite(stakeRupees) || stakeRupees < 1) {
    return res.status(400).json({ error: 'Minimum stake is ₹1' });
  }

  const stakePaise = Math.round(stakeRupees * 100);
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const wallet = getWallet(uid);
      if (!wallet || !wallet.can_play) throw new Error('DEPOSIT_REQUIRED');
      if (wallet.balance < stakePaise) throw new Error('INSUFFICIENT_BALANCE');

      db.prepare('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ?').run(
        stakePaise,
        now,
        uid
      );

      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'bet', ?, 'completed', 'card_flip', ?, ?, ?, ?)`
      ).run(
        uid,
        stakePaise,
        `FLIP-BET-${uid}-${now}`,
        `Fast Card Flip (${pick.toUpperCase()})`,
        now,
        now
      );

      recordBetCommissions(uid, stakePaise, now);

      const mode = getAppSetting('minigames_mode', 'fair');
      let rank = RANKS[crypto.randomInt(0, RANKS.length)];
      let suit = SUITS[crypto.randomInt(0, SUITS.length)];

      // House-protect mode trims big Ace / high-stake streaks slightly
      if (mode === 'house_protect' && stakePaise >= 100000) {
        if (pick === 'red' && suit.color === 'red') suit = SUITS[2];
        if (pick === 'black' && suit.color === 'black') suit = SUITS[0];
        if (pick === 'ace' && rank === 'A') rank = '7';
      } else if (mode === 'high_reward') {
        if (pick === 'ace' && crypto.randomInt(0, 100) < 25) rank = 'A';
        else if ((pick === 'red' || pick === 'black') && crypto.randomInt(0, 100) < 62) {
          suit = pick === 'red' ? SUITS[crypto.randomInt(0, 2)] : SUITS[crypto.randomInt(2, 4)];
        }
      }

      let mult = 0;
      if (pick === 'ace' && rank === 'A') mult = 5.5;
      else if (pick === 'red' && suit.color === 'red') mult = 1.96;
      else if (pick === 'black' && suit.color === 'black') mult = 1.96;

      const payoutPaise = mult > 0 ? Math.round(stakePaise * mult) : 0;

      if (payoutPaise > 0) {
        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          payoutPaise,
          now,
          uid
        );
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'win', ?, 'completed', 'card_flip', ?, ?, ?, ?)`
        ).run(
          uid,
          payoutPaise,
          `FLIP-WIN-${uid}-${now}`,
          `Card Flip Win (${rank}${suit.symbol})`,
          now,
          now
        );
      }

      return {
        card: { rank, suit: suit.symbol, color: suit.color },
        pick,
        won: payoutPaise > 0,
        multiplier: mult,
        stakePaise,
        payoutPaise,
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'DEPOSIT_REQUIRED') {
      return res.status(403).json({ error: 'Deposit at least ₹999 to unlock mini-games' });
    }
    if (err.message === 'INSUFFICIENT_BALANCE') {
      return res.status(400).json({ error: 'Insufficient wallet balance' });
    }
    throw err;
  }
});

export default router;
