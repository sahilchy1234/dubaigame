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

import { ROULETTE_LOCKOUT_SEC } from '../rouletteEngine.js';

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

export function createMiniGamesRouter(rouletteEngine) {
  const router = express.Router();
  router.use(requireAuth);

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

// ==================== DUBAI LIMBO ====================
router.post('/limbo', (req, res) => {
  const uid = req.user.id;
  const stakeRupees = Number(req.body?.stakeRupees);
  const target = Number(req.body?.targetMultiplier);

  if (!Number.isFinite(stakeRupees) || stakeRupees < 1) {
    return res.status(400).json({ error: 'Minimum stake is ₹1' });
  }
  if (!Number.isFinite(target) || target < 1.1 || target > 100) {
    return res.status(400).json({ error: 'Target multiplier must be between 1.10x and 100.00x' });
  }

  const stakePaise = Math.round(stakeRupees * 100);
  const targetRounded = Math.round(target * 100) / 100;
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
         VALUES (?, 'bet', ?, 'completed', 'limbo', ?, ?, ?, ?)`
      ).run(uid, stakePaise, `LIMBO-BET-${uid}-${now}`, `Dubai Limbo (Target ${targetRounded}x)`, now, now);

      recordBetCommissions(uid, stakePaise, now);

      const mode = getAppSetting('minigames_mode', 'fair');
      const r = (crypto.randomInt(1, 100001) / 100000);
      const rtp = mode === 'house_protect' ? 0.88 : mode === 'high_reward' ? 1.04 : 0.97;
      let rolled = Math.min(500, Math.max(1.0, Math.floor((rtp / r) * 100) / 100));

      if (mode === 'house_protect' && stakePaise >= 100000 && rolled >= targetRounded) {
        rolled = Math.max(1.0, Math.round((targetRounded * 0.72) * 100) / 100);
      }

      const won = rolled >= targetRounded;
      const payoutPaise = won ? Math.round(stakePaise * targetRounded) : 0;

      if (payoutPaise > 0) {
        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          payoutPaise,
          now,
          uid
        );
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'win', ?, 'completed', 'limbo', ?, ?, ?, ?)`
        ).run(uid, payoutPaise, `LIMBO-WIN-${uid}-${now}`, `Dubai Limbo Win (${targetRounded}x)`, now, now);
      }

      return {
        rolled,
        targetMultiplier: targetRounded,
        won,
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

// ==================== COIN LADDER & PENALTY SHOOTOUT ====================
const LADDER_CONFIG = {
  coin: {
    steps: [1.95, 3.8, 7.4, 14.5, 28, 55],
    choices: ['heads', 'tails'],
    winChancePct: 49,
    label: 'Coin Streak',
  },
  penalty: {
    steps: [1.9, 3.6, 6.8, 12],
    choices: ['left', 'center', 'right'],
    winChancePct: 50,
    label: 'Penalty Shootout',
  },
};

function formatLadderGame(row) {
  if (!row) return null;
  const cfg = LADDER_CONFIG[row.game_type];
  const history = JSON.parse(row.history_json || '[]');
  return {
    id: row.id,
    game_type: row.game_type,
    stake_paise: row.stake_paise,
    step: row.step,
    steps: cfg.steps,
    current_multiplier: row.current_multiplier,
    next_multiplier: row.step < cfg.steps.length ? cfg.steps[row.step] : row.current_multiplier,
    potential_payout:
      row.status === 'active'
        ? Math.round(row.stake_paise * row.current_multiplier)
        : row.payout_paise,
    payout_paise: row.payout_paise,
    history,
    status: row.status,
  };
}

router.get('/ladder/state', (req, res) => {
  const gameType = req.query.type === 'penalty' ? 'penalty' : 'coin';
  const active = db
    .prepare(
      "SELECT * FROM ladder_games WHERE user_id = ? AND game_type = ? AND status = 'active' ORDER BY id DESC LIMIT 1"
    )
    .get(req.user.id, gameType);
  const recent = db
    .prepare(
      "SELECT id, game_type, stake_paise, step, current_multiplier, payout_paise, status, created_at FROM ladder_games WHERE user_id = ? AND game_type = ? AND status != 'active' ORDER BY id DESC LIMIT 8"
    )
    .all(req.user.id, gameType);

  res.json({ activeGame: formatLadderGame(active), recentGames: recent });
});

router.post('/ladder/play', (req, res) => {
  const uid = req.user.id;
  const gameType = req.body?.gameType === 'penalty' ? 'penalty' : 'coin';
  const cfg = LADDER_CONFIG[gameType];
  const pick = String(req.body?.pick || '').toLowerCase();
  const stakeRupees = Number(req.body?.stakeRupees);
  const now = Date.now();

  if (!cfg.choices.includes(pick)) {
    return res.status(400).json({ error: `Invalid pick for ${cfg.label}` });
  }

  try {
    const result = runAtomic(() => {
      let game = db
        .prepare(
          "SELECT * FROM ladder_games WHERE user_id = ? AND game_type = ? AND status = 'active' ORDER BY id DESC LIMIT 1"
        )
        .get(uid, gameType);

      if (!game) {
        if (!Number.isFinite(stakeRupees) || stakeRupees < 1) {
          throw new Error('INVALID_STAKE');
        }
        const stakePaise = Math.round(stakeRupees * 100);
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
           VALUES (?, 'bet', ?, 'completed', ?, ?, ?, ?, ?)`
        ).run(uid, stakePaise, gameType, `${gameType.toUpperCase()}-${uid}-${now}`, cfg.label, now, now);

        recordBetCommissions(uid, stakePaise, now);

        const info = db
          .prepare(
            `INSERT INTO ladder_games (user_id, game_type, stake_paise, step, current_multiplier, payout_paise, history_json, status, created_at, updated_at)
             VALUES (?, ?, ?, 0, 1, 0, '[]', 'active', ?, ?)`
          )
          .run(uid, gameType, stakePaise, now, now);

        game = db.prepare('SELECT * FROM ladder_games WHERE id = ?').get(info.lastInsertRowid);
      }

      const mode = getAppSetting('minigames_mode', 'fair');
      let winPct = cfg.winChancePct;
      if (mode === 'house_protect') winPct -= 8;
      if (mode === 'high_reward') winPct += 8;
      if (mode === 'house_protect' && game.step >= 2 && game.stake_paise >= 50000) winPct = 28;

      const wonStep = crypto.randomInt(0, 100) < winPct;
      const history = JSON.parse(game.history_json || '[]');
      let outcomeLabel = pick;
      if (gameType === 'coin') {
        outcomeLabel = wonStep ? pick : pick === 'heads' ? 'tails' : 'heads';
      } else {
        if (wonStep) {
          const other = cfg.choices.filter((c) => c !== pick);
          outcomeLabel = other[crypto.randomInt(0, other.length)]; // keeper dove elsewhere -> Goal!
        } else {
          outcomeLabel = pick; // keeper saved it
        }
      }

      const nextHistory = [...history, { step: game.step + 1, pick, outcome: outcomeLabel, won: wonStep }];

      if (!wonStep) {
        db.prepare(
          "UPDATE ladder_games SET history_json = ?, status = 'lost', updated_at = ? WHERE id = ?"
        ).run(JSON.stringify(nextHistory), now, game.id);
        const lost = db.prepare('SELECT * FROM ladder_games WHERE id = ?').get(game.id);
        return {
          wonStep: false,
          outcome: outcomeLabel,
          autoCashedOut: false,
          game: formatLadderGame(lost),
          wallet: getWallet(uid),
        };
      }

      const nextStep = game.step + 1;
      const nextMult = cfg.steps[nextStep - 1];

      if (nextStep >= cfg.steps.length) {
        const payout = Math.round(game.stake_paise * nextMult);
        db.prepare(
          "UPDATE ladder_games SET step = ?, current_multiplier = ?, payout_paise = ?, history_json = ?, status = 'won', updated_at = ? WHERE id = ?"
        ).run(nextStep, nextMult, payout, JSON.stringify(nextHistory), now, game.id);
        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          payout,
          now,
          uid
        );
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'win', ?, 'completed', ?, ?, ?, ?, ?)`
        ).run(
          uid,
          payout,
          gameType,
          `${gameType.toUpperCase()}-WIN-${game.id}`,
          `${cfg.label} Max Clear (${nextMult}x)`,
          now,
          now
        );

        const wonMax = db.prepare('SELECT * FROM ladder_games WHERE id = ?').get(game.id);
        return {
          wonStep: true,
          outcome: outcomeLabel,
          autoCashedOut: true,
          game: formatLadderGame(wonMax),
          wallet: getWallet(uid),
        };
      }

      db.prepare(
        `UPDATE ladder_games SET step = ?, current_multiplier = ?, history_json = ?, updated_at = ? WHERE id = ?`
      ).run(nextStep, nextMult, JSON.stringify(nextHistory), now, game.id);

      const updated = db.prepare('SELECT * FROM ladder_games WHERE id = ?').get(game.id);
      return {
        wonStep: true,
        outcome: outcomeLabel,
        autoCashedOut: false,
        game: formatLadderGame(updated),
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'INVALID_STAKE') return res.status(400).json({ error: 'Minimum stake is ₹1' });
    if (err.message === 'DEPOSIT_REQUIRED') return res.status(403).json({ error: 'Deposit at least ₹999 to unlock mini-games' });
    if (err.message === 'INSUFFICIENT_BALANCE') return res.status(400).json({ error: 'Insufficient wallet balance' });
    throw err;
  }
});

router.post('/ladder/cashout', (req, res) => {
  const uid = req.user.id;
  const gameId = Number(req.body?.gameId);
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const game = db
        .prepare("SELECT * FROM ladder_games WHERE id = ? AND user_id = ? AND status = 'active'")
        .get(gameId, uid);
      if (!game) throw new Error('GAME_NOT_ACTIVE');
      if (game.step < 1) throw new Error('NO_STEPS');

      const cfg = LADDER_CONFIG[game.game_type];
      const payout = Math.round(game.stake_paise * game.current_multiplier);
      db.prepare(
        "UPDATE ladder_games SET payout_paise = ?, status = 'won', updated_at = ? WHERE id = ?"
      ).run(payout, now, game.id);
      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        payout,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'win', ?, 'completed', ?, ?, ?, ?, ?)`
      ).run(
        uid,
        payout,
        game.game_type,
        `${game.game_type.toUpperCase()}-WIN-${game.id}`,
        `${cfg.label} Cashout (${game.current_multiplier}x)`,
        now,
        now
      );

      const settled = db.prepare('SELECT * FROM ladder_games WHERE id = ?').get(game.id);
      return { payoutPaise: payout, game: formatLadderGame(settled), wallet: getWallet(uid) };
    });
    res.json(result);
  } catch (err) {
    if (err.message === 'GAME_NOT_ACTIVE') return res.status(400).json({ error: 'No active streak to collect' });
    if (err.message === 'NO_STEPS') return res.status(400).json({ error: 'Win at least 1 round first' });
    throw err;
  }
});

// ==================== DUBAI GOLD SCRATCH CARD ====================
const SCRATCH_SYMBOLS = [
  { key: 'coin', label: '1.5x', mult: 1.5 },
  { key: 'star', label: '2x', mult: 2 },
  { key: 'gem', label: '3x', mult: 3 },
  { key: 'crown', label: '5x', mult: 5 },
  { key: 'trophy', label: '10x', mult: 10 },
  { key: 'diamond7', label: '50x', mult: 50 },
];

function generateScratchBoard(mode) {
  let winMult = 0;
  let winSym = null;
  const roll = crypto.randomInt(0, 1000);
  const winThreshold = mode === 'house_protect' ? 220 : mode === 'high_reward' ? 420 : 320;

  if (roll < winThreshold) {
    // Pick winning symbol weighted
    const symRoll = crypto.randomInt(0, 100);
    if (symRoll < 45) winSym = SCRATCH_SYMBOLS[0]; // 1.5x
    else if (symRoll < 75) winSym = SCRATCH_SYMBOLS[1]; // 2x
    else if (symRoll < 90) winSym = SCRATCH_SYMBOLS[2]; // 3x
    else if (symRoll < 97) winSym = SCRATCH_SYMBOLS[3]; // 5x
    else if (symRoll < 99) winSym = SCRATCH_SYMBOLS[4]; // 10x
    else winSym = SCRATCH_SYMBOLS[5]; // 50x
    winMult = winSym.mult;
  }

  let panels = [];
  if (winSym) {
    panels = [winSym.key, winSym.key, winSym.key];
    const others = SCRATCH_SYMBOLS.filter((s) => s.key !== winSym.key);
    const counts = {};
    while (panels.length < 6) {
      const pick = others[crypto.randomInt(0, others.length)].key;
      if ((counts[pick] || 0) < 2) {
        counts[pick] = (counts[pick] || 0) + 1;
        panels.push(pick);
      }
    }
  } else {
    const counts = {};
    while (panels.length < 6) {
      const pick = SCRATCH_SYMBOLS[crypto.randomInt(0, SCRATCH_SYMBOLS.length)].key;
      if ((counts[pick] || 0) < 2) {
        counts[pick] = (counts[pick] || 0) + 1;
        panels.push(pick);
      }
    }
  }

  for (let i = panels.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [panels[i], panels[j]] = [panels[j], panels[i]];
  }
  return { panels, winMult };
}

function formatScratchCard(row) {
  if (!row) return null;
  const panels = JSON.parse(row.panels_json || '[]');
  const revealed = JSON.parse(row.revealed_json || '[]');
  return {
    id: row.id,
    stake_paise: row.stake_paise,
    revealed,
    panels: panels.map((p, idx) => (row.status === 'claimed' || revealed.includes(idx) ? p : null)),
    win_multiplier: row.status === 'claimed' ? row.win_multiplier : undefined,
    payout_paise: row.status === 'claimed' ? row.payout_paise : undefined,
    status: row.status,
  };
}

router.get('/scratch/state', (req, res) => {
  const active = db
    .prepare("SELECT * FROM scratch_cards WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1")
    .get(req.user.id);
  res.json({ activeCard: formatScratchCard(active) });
});

router.post('/scratch/buy', (req, res) => {
  const uid = req.user.id;
  const stakeRupees = Number(req.body?.stakeRupees);
  if (!Number.isFinite(stakeRupees) || stakeRupees < 10) {
    return res.status(400).json({ error: 'Minimum scratch card price is ₹10' });
  }
  const stakePaise = Math.round(stakeRupees * 100);
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const existing = db
        .prepare("SELECT id FROM scratch_cards WHERE user_id = ? AND status = 'active' LIMIT 1")
        .get(uid);
      if (existing) throw new Error('ACTIVE_CARD_EXISTS');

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
         VALUES (?, 'bet', ?, 'completed', 'scratch', ?, ?, ?, ?)`
      ).run(uid, stakePaise, `SCRATCH-BET-${uid}-${now}`, `Dubai Gold Scratch Card (₹${stakeRupees})`, now, now);

      recordBetCommissions(uid, stakePaise, now);

      const mode = getAppSetting('minigames_mode', 'fair');
      const { panels, winMult } = generateScratchBoard(mode);
      const payoutPaise = winMult > 0 ? Math.round(stakePaise * winMult) : 0;

      const info = db
        .prepare(
          `INSERT INTO scratch_cards (user_id, stake_paise, panels_json, revealed_json, win_multiplier, payout_paise, status, created_at, updated_at)
           VALUES (?, ?, ?, '[]', ?, ?, 'active', ?, ?)`
        )
        .run(uid, stakePaise, JSON.stringify(panels), winMult, payoutPaise, now, now);

      const card = db.prepare('SELECT * FROM scratch_cards WHERE id = ?').get(info.lastInsertRowid);
      return { card: formatScratchCard(card), wallet: getWallet(uid) };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'ACTIVE_CARD_EXISTS') return res.status(400).json({ error: 'Finish scratching your current card first' });
    if (err.message === 'DEPOSIT_REQUIRED') return res.status(403).json({ error: 'Deposit at least ₹999 to unlock mini-games' });
    if (err.message === 'INSUFFICIENT_BALANCE') return res.status(400).json({ error: 'Insufficient wallet balance' });
    throw err;
  }
});

router.post('/scratch/reveal', (req, res) => {
  const uid = req.user.id;
  const cardId = Number(req.body?.cardId);
  const revealAll = Boolean(req.body?.revealAll);
  const panelIndex = Number(req.body?.panelIndex);
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const card = db
        .prepare("SELECT * FROM scratch_cards WHERE id = ? AND user_id = ? AND status = 'active'")
        .get(cardId, uid);
      if (!card) throw new Error('CARD_NOT_ACTIVE');

      const revealed = JSON.parse(card.revealed_json || '[]');
      let nextRevealed = revealed;
      if (revealAll) {
        nextRevealed = [0, 1, 2, 3, 4, 5];
      } else {
        if (!Number.isInteger(panelIndex) || panelIndex < 0 || panelIndex > 5) {
          throw new Error('INVALID_PANEL');
        }
        if (!revealed.includes(panelIndex)) {
          nextRevealed = [...revealed, panelIndex];
        }
      }

      if (nextRevealed.length >= 6) {
        db.prepare(
          "UPDATE scratch_cards SET revealed_json = ?, status = 'claimed', updated_at = ? WHERE id = ?"
        ).run(JSON.stringify(nextRevealed), now, card.id);

        if (card.payout_paise > 0) {
          db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
            card.payout_paise,
            now,
            uid
          );
          db.prepare(
            `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
             VALUES (?, 'win', ?, 'completed', 'scratch', ?, ?, ?, ?)`
          ).run(
            uid,
            card.payout_paise,
            `SCRATCH-WIN-${card.id}`,
            `Gold Scratch Match (${card.win_multiplier}x)`,
            now,
            now
          );
        }
      } else {
        db.prepare('UPDATE scratch_cards SET revealed_json = ?, updated_at = ? WHERE id = ?').run(
          JSON.stringify(nextRevealed),
          now,
          card.id
        );
      }

      const updated = db.prepare('SELECT * FROM scratch_cards WHERE id = ?').get(card.id);
      return { card: formatScratchCard(updated), wallet: getWallet(uid) };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'CARD_NOT_ACTIVE') return res.status(400).json({ error: 'No active scratch card' });
    if (err.message === 'INVALID_PANEL') return res.status(400).json({ error: 'Invalid foil panel' });
    throw err;
  }
});

// ==================== MYSTERY TREASURE CHESTS ====================
router.post('/chests', (req, res) => {
  const uid = req.user.id;
  const stakeRupees = Number(req.body?.stakeRupees);
  const chosenIndex = Number(req.body?.chosenIndex);

  if (!Number.isFinite(stakeRupees) || stakeRupees < 1) {
    return res.status(400).json({ error: 'Minimum stake is ₹1' });
  }
  if (!Number.isInteger(chosenIndex) || chosenIndex < 0 || chosenIndex > 3) {
    return res.status(400).json({ error: 'Pick chest 1 to 4' });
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
         VALUES (?, 'bet', ?, 'completed', 'chests', ?, ?, ?, ?)`
      ).run(uid, stakePaise, `CHEST-BET-${uid}-${now}`, `Mystery Chest #${chosenIndex + 1}`, now, now);

      recordBetCommissions(uid, stakePaise, now);

      const mode = getAppSetting('minigames_mode', 'fair');
      const chests =
        mode === 'house_protect'
          ? [0, 0, 1.4, 2.5]
          : mode === 'high_reward'
          ? [0, 1.4, 2.5, 8]
          : [0, 0.5, 1.4, 8];

      // Fair shuffle with weighted tilt in house_protect
      for (let i = chests.length - 1; i > 0; i--) {
        const j = crypto.randomInt(0, i + 1);
        [chests[i], chests[j]] = [chests[j], chests[i]];
      }
      if (mode === 'high_reward' && chests[chosenIndex] === 0 && crypto.randomInt(0, 100) < 40) {
        const nonZero = chests.findIndex((v) => v >= 1.4);
        if (nonZero !== -1) [chests[chosenIndex], chests[nonZero]] = [chests[nonZero], chests[chosenIndex]];
      }

      const mult = chests[chosenIndex];
      const payoutPaise = mult > 0 ? Math.round(stakePaise * mult) : 0;

      if (payoutPaise > 0) {
        db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
          payoutPaise,
          now,
          uid
        );
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'win', ?, 'completed', 'chests', ?, ?, ?, ?)`
        ).run(uid, payoutPaise, `CHEST-WIN-${uid}-${now}`, `Mystery Chest (${mult}x)`, now, now);
      }

      return {
        chosenIndex,
        chests,
        multiplier: mult,
        won: payoutPaise > 0,
        stakePaise,
        payoutPaise,
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'DEPOSIT_REQUIRED') return res.status(403).json({ error: 'Deposit at least ₹999 to unlock mini-games' });
    if (err.message === 'INSUFFICIENT_BALANCE') return res.status(400).json({ error: 'Insufficient wallet balance' });
    throw err;
  }
});

// ==================== MINI ROULETTE (15s ROUNDS) ====================
router.get('/roulette/state', (req, res) => {
  const snapshot = rouletteEngine.getSnapshot();
  const history = db
    .prepare(
      "SELECT id, period_id, winning_slot, color, end_time FROM roulette_rounds WHERE status = 'settled' ORDER BY id DESC LIMIT 20"
    )
    .all();
  const myBets = db
    .prepare(
      `SELECT rb.*, rr.winning_slot, rr.color AS round_color
       FROM roulette_bets rb
       LEFT JOIN roulette_rounds rr ON rb.round_id = rr.id
       WHERE rb.user_id = ?
       ORDER BY rb.id DESC LIMIT 15`
    )
    .all(req.user.id);

  res.json({ snapshot, history, myBets });
});

router.post('/roulette/bet', (req, res) => {
  const uid = req.user.id;
  const betValue = String(req.body?.betValue || '').toLowerCase();
  const stakeRupees = Number(req.body?.stakeRupees);

  if (!['red', 'black', 'odd', 'even', 'zero'].includes(betValue)) {
    return res.status(400).json({ error: 'Choose Red, Black, Odd, Even, or Gold Zero' });
  }
  if (!Number.isFinite(stakeRupees) || stakeRupees < 1) {
    return res.status(400).json({ error: 'Minimum stake is ₹1' });
  }

  const stakePaise = Math.round(stakeRupees * 100);
  const now = Date.now();
  const snap = rouletteEngine.getSnapshot();
  if (!snap || snap.status !== 'open' || snap.remaining <= ROULETTE_LOCKOUT_SEC) {
    return res.status(400).json({ error: 'Spinning! Wait for next 15s round.' });
  }

  try {
    const result = runAtomic(() => {
      const round = db.prepare('SELECT * FROM roulette_rounds WHERE id = ?').get(snap.roundId);
      if (!round || round.status !== 'open' || round.end_time - now <= ROULETTE_LOCKOUT_SEC * 1000) {
        throw new Error('ROUND_LOCKED');
      }

      const wallet = getWallet(uid);
      if (!wallet || !wallet.can_play) throw new Error('DEPOSIT_REQUIRED');
      if (wallet.balance < stakePaise) throw new Error('INSUFFICIENT_BALANCE');

      db.prepare('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ?').run(
        stakePaise,
        now,
        uid
      );

      const info = db
        .prepare(
          `INSERT INTO roulette_bets (user_id, round_id, period_id, bet_value, amount_paise, payout_paise, status, created_at)
           VALUES (?, ?, ?, ?, ?, 0, 'pending', ?)`
        )
        .run(uid, round.id, round.period_id, betValue, stakePaise, now);

      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'bet', ?, 'completed', 'roulette', ?, ?, ?, ?)`
      ).run(
        uid,
        stakePaise,
        `${round.period_id}-${info.lastInsertRowid}`,
        `Mini Roulette (${betValue.toUpperCase()})`,
        now,
        now
      );

      recordBetCommissions(uid, stakePaise, now);

      return {
        bet: db.prepare('SELECT * FROM roulette_bets WHERE id = ?').get(info.lastInsertRowid),
        wallet: getWallet(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'ROUND_LOCKED') return res.status(400).json({ error: 'Round locked! Wait a moment.' });
    if (err.message === 'DEPOSIT_REQUIRED') return res.status(403).json({ error: 'Deposit at least ₹999 to unlock mini-games' });
    if (err.message === 'INSUFFICIENT_BALANCE') return res.status(400).json({ error: 'Insufficient wallet balance' });
    throw err;
  }
});

return router;
}
