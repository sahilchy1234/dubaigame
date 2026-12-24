import crypto from 'crypto';
import db, { runAtomic } from './db.js';

export const ROULETTE_DURATION_SEC = 15;
export const ROULETTE_LOCKOUT_SEC = 3;

export function getRouletteMeta(slot) {
  const n = Number(slot);
  if (n === 0) return { slot: 0, color: 'gold', parity: 'zero' };
  const color = n % 2 === 1 ? 'red' : 'black';
  const parity = n % 2 === 1 ? 'odd' : 'even';
  return { slot: n, color, parity };
}

export function calculateRoulettePayout(betValue, amountPaise, winningSlot) {
  const meta = getRouletteMeta(winningSlot);
  if (betValue === 'zero') {
    return meta.slot === 0 ? Math.floor(amountPaise * 14) : 0;
  }
  if (betValue === 'red' || betValue === 'black') {
    return meta.color === betValue ? Math.floor(amountPaise * 1.96) : 0;
  }
  if (betValue === 'odd' || betValue === 'even') {
    return meta.parity === betValue ? Math.floor(amountPaise * 1.96) : 0;
  }
  return 0;
}

function nextRoulettePeriodId(now) {
  const d = new Date(now);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const prefix = `${yyyy}${mm}${dd}R`;
  const last = db
    .prepare("SELECT period_id FROM roulette_rounds WHERE period_id LIKE ? ORDER BY id DESC LIMIT 1")
    .get(`${prefix}%`);
  if (!last) return `${prefix}0001`;
  const seq = Number(last.period_id.slice(prefix.length)) || 0;
  return `${prefix}${String(seq + 1).padStart(4, '0')}`;
}

function seedRouletteHistoryIfEmpty() {
  const cnt = db.prepare("SELECT COUNT(*) AS cnt FROM roulette_rounds WHERE status = 'settled'").get().cnt;
  if (cnt > 0) return;

  const now = Date.now();
  const d = new Date(now);
  const prefix = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}R`;
  const stmt = db.prepare(
    `INSERT INTO roulette_rounds (period_id, winning_slot, color, status, start_time, end_time)
     VALUES (?, ?, ?, 'settled', ?, ?)`
  );
  runAtomic(() => {
    for (let i = 12; i >= 1; i--) {
      const slot = crypto.randomInt(0, 15);
      const { color } = getRouletteMeta(slot);
      const pid = `${prefix}${String(13 - i).padStart(4, '0')}`;
      const start = now - i * ROULETTE_DURATION_SEC * 1000;
      stmt.run(pid, slot, color, start, start + ROULETTE_DURATION_SEC * 1000);
    }
  });
}

export class MiniRouletteEngine {
  constructor(broadcast) {
    this.broadcast = broadcast;
    this.activeRound = null;
    this.scheduledSlot = null; // { roundId, slot, isOverridden }
    this.timer = null;
  }

  ensureScheduledSlot() {
    const round = this.activeRound;
    if (!round) return null;
    if (!this.scheduledSlot || this.scheduledSlot.roundId !== round.id) {
      const slot = crypto.randomInt(0, 15);
      this.scheduledSlot = { roundId: round.id, slot, isOverridden: false };
    }
    return {
      roundId: this.scheduledSlot.roundId,
      isOverridden: this.scheduledSlot.isOverridden,
      ...getRouletteMeta(this.scheduledSlot.slot),
    };
  }

  setNextSlot(slot) {
    if (!this.activeRound) return null;
    const n = Number(slot);
    if (!Number.isInteger(n) || n < 0 || n > 14) return null;
    this.scheduledSlot = { roundId: this.activeRound.id, slot: n, isOverridden: true };
    return this.ensureScheduledSlot();
  }

  randomizeNextSlot() {
    if (!this.activeRound) return null;
    const n = crypto.randomInt(0, 15);
    this.scheduledSlot = { roundId: this.activeRound.id, slot: n, isOverridden: false };
    return this.ensureScheduledSlot();
  }

  start() {
    const now = Date.now();
    seedRouletteHistoryIfEmpty();
    let openRound = db
      .prepare("SELECT * FROM roulette_rounds WHERE status IN ('open', 'locked') ORDER BY id DESC LIMIT 1")
      .get();

    if (!openRound || openRound.end_time <= now) {
      if (openRound) this.settleRound(openRound);
      openRound = this.createNewRound(now);
    }
    this.activeRound = openRound;
    this.ensureScheduledSlot();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  createNewRound(now) {
    const periodId = nextRoulettePeriodId(now);
    const startTime = now;
    const endTime = now + ROULETTE_DURATION_SEC * 1000;
    const info = db
      .prepare(
        `INSERT INTO roulette_rounds (period_id, status, start_time, end_time)
         VALUES (?, 'open', ?, ?)`
      )
      .run(periodId, startTime, endTime);

    const created = {
      id: info.lastInsertRowid,
      period_id: periodId,
      status: 'open',
      start_time: startTime,
      end_time: endTime,
    };
    this.activeRound = created;
    this.ensureScheduledSlot();
    return created;
  }

  settleRound(round) {
    const sched = this.scheduledSlot;
    const winningSlot =
      sched && sched.roundId === round.id && Number.isInteger(sched.slot)
        ? sched.slot
        : crypto.randomInt(0, 15);
    const { color, parity } = getRouletteMeta(winningSlot);
    const now = Date.now();
    const affectedUsers = new Set();

    runAtomic(() => {
      db.prepare(
        `UPDATE roulette_rounds SET winning_slot = ?, color = ?, status = 'settled' WHERE id = ?`
      ).run(winningSlot, color, round.id);

      const pendingBets = db
        .prepare("SELECT * FROM roulette_bets WHERE round_id = ? AND status = 'pending'")
        .all(round.id);

      for (const b of pendingBets) {
        const payout = calculateRoulettePayout(b.bet_value, b.amount_paise, winningSlot);
        const status = payout > 0 ? 'won' : 'lost';
        db.prepare('UPDATE roulette_bets SET payout_paise = ?, status = ? WHERE id = ?').run(
          payout,
          status,
          b.id
        );

        if (payout > 0) {
          db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
            payout,
            now,
            b.user_id
          );
          db.prepare(
            `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
             VALUES (?, 'win', ?, 'completed', 'roulette', ?, ?, ?, ?)`
          ).run(
            b.user_id,
            payout,
            `${b.period_id}-${b.id}`,
            `Mini Roulette Win (${b.bet_value.toUpperCase()} on #${winningSlot})`,
            now,
            now
          );
        }
        affectedUsers.add(b.user_id);
      }
    });

    const settled = {
      ...round,
      winning_slot: winningSlot,
      color,
      parity,
      status: 'settled',
    };

    this.broadcast({
      type: 'roulette_settled',
      round: settled,
      affectedUserIds: Array.from(affectedUsers),
    });

    return settled;
  }

  tick() {
    const now = Date.now();
    let round = this.activeRound;
    if (!round) round = this.createNewRound(now);

    const remainingSec = Math.max(0, Math.ceil((round.end_time - now) / 1000));
    if (remainingSec <= 0) {
      this.settleRound(round);
      round = this.createNewRound(now);
    } else if (remainingSec <= ROULETTE_LOCKOUT_SEC && round.status !== 'locked') {
      round.status = 'locked';
      db.prepare("UPDATE roulette_rounds SET status = 'locked' WHERE id = ?").run(round.id);
    }

    this.broadcast({
      type: 'roulette_tick',
      roulette: this.getSnapshot(),
      serverTime: now,
    });
  }

  getSnapshot() {
    const r = this.activeRound;
    if (!r) return null;
    return {
      roundId: r.id,
      periodId: r.period_id,
      status: r.status,
      remaining: Math.max(0, Math.ceil((r.end_time - Date.now()) / 1000)),
      duration: ROULETTE_DURATION_SEC,
    };
  }
}
