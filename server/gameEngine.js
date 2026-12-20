import crypto from 'crypto';
import db, { runAtomic } from './db.js';

export const ROOMS = {
  '30s': { key: '30s', label: 'WinGo 30sec', durationSec: 30, code: '1' },
  '1m': { key: '1m', label: 'WinGo 1Min', durationSec: 60, code: '2' },
  '3m': { key: '3m', label: 'WinGo 3Min', durationSec: 180, code: '3' },
  '5m': { key: '5m', label: 'WinGo 5Min', durationSec: 300, code: '4' },
};

export const LOCKOUT_SECONDS = 5;

export function getOutcomeMeta(num) {
  const size = num >= 5 ? 'big' : 'small';
  let color = 'red';
  if (num === 0) color = 'red_violet';
  else if (num === 5) color = 'green_violet';
  else if ([1, 3, 7, 9].includes(num)) color = 'green';
  return { size, color };
}

export function calculatePayout(betType, betValue, totalAmount, winningNumber) {
  const { size, color } = getOutcomeMeta(winningNumber);

  if (betType === 'number') {
    return Number(betValue) === winningNumber ? Math.floor(totalAmount * 8.82) : 0;
  }

  if (betType === 'size') {
    return betValue === size ? Math.floor(totalAmount * 1.96) : 0;
  }

  if (betType === 'color') {
    if (betValue === 'violet') {
      return winningNumber === 0 || winningNumber === 5 ? Math.floor(totalAmount * 4.41) : 0;
    }
    if (betValue === 'green') {
      if (winningNumber === 5) return Math.floor(totalAmount * 1.47);
      if (color === 'green') return Math.floor(totalAmount * 1.96);
      return 0;
    }
    if (betValue === 'red') {
      if (winningNumber === 0) return Math.floor(totalAmount * 1.47);
      if (color === 'red') return Math.floor(totalAmount * 1.96);
      return 0;
    }
  }

  return 0;
}

function formatDatePrefix(ts) {
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

function nextPeriodId(roomKey, now) {
  const room = ROOMS[roomKey];
  const prefix = `${formatDatePrefix(now)}${room.code}000`;
  const last = db
    .prepare('SELECT period_id FROM rounds WHERE room = ? AND period_id LIKE ? ORDER BY id DESC LIMIT 1')
    .get(roomKey, `${prefix}%`);

  let seq = 51370;
  if (last) {
    const tail = Number(last.period_id.slice(prefix.length));
    if (!Number.isNaN(tail)) seq = tail + 1;
  }
  return `${prefix}${String(seq).padStart(5, '0')}`;
}

function seedHistoryIfEmpty(roomKey) {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM rounds WHERE room = ? AND status = ?').get(roomKey, 'settled').cnt;
  if (count >= 50) return;

  const now = Date.now();
  const durationMs = ROOMS[roomKey].durationSec * 1000;
  const toCreate = 80 - count;

  runAtomic(() => {
    for (let i = toCreate; i >= 1; i--) {
      const endTime = now - i * durationMs;
      const startTime = endTime - durationMs;
      const periodId = nextPeriodId(roomKey, now);
      const winningNumber = crypto.randomInt(0, 10);
      const { color, size } = getOutcomeMeta(winningNumber);

      db.prepare(
        `INSERT INTO rounds (period_id, room, winning_number, color, size, status, start_time, end_time)
         VALUES (?, ?, ?, ?, ?, 'settled', ?, ?)`
      ).run(periodId, roomKey, winningNumber, color, size, startTime, endTime);
    }
  });
}

export class GameEngine {
  constructor(broadcastFn) {
    this.broadcast = broadcastFn;
    this.activeRounds = {};
    this.scheduledResults = {};
    this.timer = null;
  }

  ensureScheduledResult(roomKey) {
    const round = this.activeRounds[roomKey];
    if (!round) return null;
    const existing = this.scheduledResults[roomKey];
    if (!existing || existing.roundId !== round.id) {
      const num = crypto.randomInt(0, 10);
      this.scheduledResults[roomKey] = {
        roundId: round.id,
        number: num,
        isOverridden: false,
      };
    }
    const cur = this.scheduledResults[roomKey];
    return {
      roundId: cur.roundId,
      number: cur.number,
      isOverridden: cur.isOverridden,
      ...getOutcomeMeta(cur.number),
    };
  }

  setNextResult(roomKey, number) {
    const round = this.activeRounds[roomKey];
    if (!round) return null;
    const n = Number(number);
    if (!Number.isInteger(n) || n < 0 || n > 9) return null;
    this.scheduledResults[roomKey] = {
      roundId: round.id,
      number: n,
      isOverridden: true,
    };
    return this.ensureScheduledResult(roomKey);
  }

  randomizeNextResult(roomKey) {
    const round = this.activeRounds[roomKey];
    if (!round) return null;
    const n = crypto.randomInt(0, 10);
    this.scheduledResults[roomKey] = {
      roundId: round.id,
      number: n,
      isOverridden: false,
    };
    return this.ensureScheduledResult(roomKey);
  }

  start() {
    const now = Date.now();
    for (const roomKey of Object.keys(ROOMS)) {
      seedHistoryIfEmpty(roomKey);
      let openRound = db
        .prepare("SELECT * FROM rounds WHERE room = ? AND status IN ('open', 'locked') ORDER BY id DESC LIMIT 1")
        .get(roomKey);

      if (!openRound || openRound.end_time <= now) {
        if (openRound) {
          this.settleRound(openRound);
        }
        openRound = this.createNewRound(roomKey, now);
      }
      this.activeRounds[roomKey] = openRound;
      this.ensureScheduledResult(roomKey);
    }

    this.timer = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  createNewRound(roomKey, now) {
    const durationMs = ROOMS[roomKey].durationSec * 1000;
    const periodId = nextPeriodId(roomKey, now);
    const startTime = now;
    const endTime = now + durationMs;

    const info = db
      .prepare(
        `INSERT INTO rounds (period_id, room, status, start_time, end_time)
         VALUES (?, ?, 'open', ?, ?)`
      )
      .run(periodId, roomKey, startTime, endTime);

    const created = {
      id: info.lastInsertRowid,
      period_id: periodId,
      room: roomKey,
      status: 'open',
      start_time: startTime,
      end_time: endTime,
    };
    this.activeRounds[roomKey] = created;
    this.ensureScheduledResult(roomKey);
    return created;
  }

  settleRound(round) {
    const scheduled = this.scheduledResults[round.room];
    const winningNumber =
      scheduled && scheduled.roundId === round.id && Number.isInteger(scheduled.number)
        ? scheduled.number
        : crypto.randomInt(0, 10);
    const { color, size } = getOutcomeMeta(winningNumber);
    const now = Date.now();
    const affectedUsers = new Set();

    runAtomic(() => {
      db.prepare(
        `UPDATE rounds SET winning_number = ?, color = ?, size = ?, status = 'settled' WHERE id = ?`
      ).run(winningNumber, color, size, round.id);

      const pendingBets = db.prepare("SELECT * FROM bets WHERE round_id = ? AND status = 'pending'").all(round.id);

      for (const bet of pendingBets) {
        const payout = calculatePayout(bet.bet_type, bet.bet_value, bet.total_amount, winningNumber);
        const betStatus = payout > 0 ? 'won' : 'lost';

        db.prepare('UPDATE bets SET payout_amount = ?, status = ? WHERE id = ?').run(payout, betStatus, bet.id);

        if (payout > 0) {
          db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
            payout,
            now,
            bet.user_id
          );
          db.prepare(
            `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
             VALUES (?, 'win', ?, 'completed', 'game', ?, ?, ?, ?)`
          ).run(
            bet.user_id,
            payout,
            `${bet.period_id}-${bet.id}`,
            `Won ${bet.room} (${bet.bet_value}) on #${winningNumber}`,
            now,
            now
          );
        }
        affectedUsers.add(bet.user_id);
      }
    });

    const settledRound = {
      ...round,
      winning_number: winningNumber,
      color,
      size,
      status: 'settled',
    };

    this.broadcast({
      type: 'round_settled',
      room: round.room,
      round: settledRound,
      affectedUserIds: Array.from(affectedUsers),
    });

    return settledRound;
  }

  tick() {
    const now = Date.now();
    const snapshot = {};

    for (const roomKey of Object.keys(ROOMS)) {
      let round = this.activeRounds[roomKey];
      const remainingMs = round.end_time - now;
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

      if (remainingSec <= 0) {
        this.settleRound(round);
        round = this.createNewRound(roomKey, now);
        this.activeRounds[roomKey] = round;
      } else if (remainingSec <= LOCKOUT_SECONDS && round.status !== 'locked') {
        round.status = 'locked';
        db.prepare("UPDATE rounds SET status = 'locked' WHERE id = ?").run(round.id);
      }

      const freshRemaining = Math.max(0, Math.ceil((round.end_time - now) / 1000));
      snapshot[roomKey] = {
        roundId: round.id,
        periodId: round.period_id,
        room: roomKey,
        status: round.status,
        remaining: freshRemaining,
        duration: ROOMS[roomKey].durationSec,
      };
    }

    this.broadcast({ type: 'tick', rooms: snapshot, serverTime: now });
  }

  getSnapshot() {
    const now = Date.now();
    const snapshot = {};
    for (const roomKey of Object.keys(ROOMS)) {
      const round = this.activeRounds[roomKey];
      if (!round) continue;
      snapshot[roomKey] = {
        roundId: round.id,
        periodId: round.period_id,
        room: roomKey,
        status: round.status,
        remaining: Math.max(0, Math.ceil((round.end_time - now) / 1000)),
        duration: ROOMS[roomKey].durationSec,
      };
    }
    return snapshot;
  }
}
