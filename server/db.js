import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || path.join(__dirname, 'bigsmall.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('temp_store = MEMORY');
db.pragma('cache_size = -16000');
db.pragma('busy_timeout = 5000');
db.pragma('foreign_keys = ON');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      contact TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      user_id INTEGER PRIMARY KEY,
      balance INTEGER NOT NULL DEFAULT 0,
      locked_balance INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS withdraw_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      method TEXT NOT NULL,
      label TEXT NOT NULL,
      upi_id TEXT,
      bank_name TEXT,
      account_number TEXT,
      ifsc TEXT,
      holder_name TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      method TEXT NOT NULL DEFAULT 'system',
      reference_id TEXT,
      note TEXT,
      meta_json TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_id TEXT NOT NULL,
      room TEXT NOT NULL,
      winning_number INTEGER,
      color TEXT,
      size TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      start_time INTEGER NOT NULL,
      end_time INTEGER NOT NULL,
      UNIQUE(period_id, room)
    );

    CREATE TABLE IF NOT EXISTS bets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      round_id INTEGER NOT NULL,
      period_id TEXT NOT NULL,
      room TEXT NOT NULL,
      bet_type TEXT NOT NULL,
      bet_value TEXT NOT NULL,
      base_amount INTEGER NOT NULL,
      multiplier INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      payout_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (round_id) REFERENCES rounds(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS referral_commissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_id INTEGER NOT NULL,
      referred_user_id INTEGER NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      source_type TEXT NOT NULL,
      source_amount INTEGER NOT NULL DEFAULT 0,
      commission_amount INTEGER NOT NULL,
      claimed INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (referrer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (referred_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_rounds_room_status ON rounds(room, status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_bets_user_room ON bets(user_id, room, id DESC);
    CREATE INDEX IF NOT EXISTS idx_bets_round ON bets(round_id);
    CREATE INDEX IF NOT EXISTS idx_bets_round_status ON bets(round_id, status);
    CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_user_type_status ON transactions(user_id, type, status);
    CREATE INDEX IF NOT EXISTS idx_ref_referrer ON referral_commissions(referrer_id, claimed, id DESC);

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS spin_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      spin_type TEXT NOT NULL,
      prize_paise INTEGER NOT NULL,
      prize_label TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS mines_games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      stake_paise INTEGER NOT NULL,
      mine_count INTEGER NOT NULL,
      mines_json TEXT NOT NULL,
      revealed_json TEXT NOT NULL,
      current_multiplier REAL NOT NULL DEFAULT 1,
      payout_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_spin_user ON spin_logs(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_mines_user ON mines_games(user_id, status, id DESC);

    CREATE TABLE IF NOT EXISTS ladder_games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      game_type TEXT NOT NULL,
      stake_paise INTEGER NOT NULL,
      step INTEGER NOT NULL DEFAULT 0,
      current_multiplier REAL NOT NULL DEFAULT 1,
      payout_paise INTEGER NOT NULL DEFAULT 0,
      history_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS scratch_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      stake_paise INTEGER NOT NULL,
      panels_json TEXT NOT NULL,
      revealed_json TEXT NOT NULL,
      win_multiplier REAL NOT NULL DEFAULT 0,
      payout_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS roulette_rounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_id TEXT NOT NULL UNIQUE,
      winning_slot INTEGER,
      color TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      start_time INTEGER NOT NULL,
      end_time INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS roulette_bets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      round_id INTEGER NOT NULL,
      period_id TEXT NOT NULL,
      bet_value TEXT NOT NULL,
      amount_paise INTEGER NOT NULL,
      payout_paise INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (round_id) REFERENCES roulette_rounds(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_ladder_user ON ladder_games(user_id, game_type, status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_scratch_user ON scratch_cards(user_id, status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_roulette_status ON roulette_rounds(status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_roulette_bets_round ON roulette_bets(round_id, status);
  `);

  // Safe migrations for referral_code, referred_by, bonus_spins, and extra_wager_paise on existing users table
  const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!userCols.includes('referral_code')) {
    db.exec('ALTER TABLE users ADD COLUMN referral_code TEXT');
  }
  if (!userCols.includes('referred_by')) {
    db.exec('ALTER TABLE users ADD COLUMN referred_by INTEGER');
  }
  if (!userCols.includes('bonus_spins')) {
    db.exec('ALTER TABLE users ADD COLUMN bonus_spins INTEGER NOT NULL DEFAULT 0');
  }
  if (!userCols.includes('extra_wager_paise')) {
    db.exec('ALTER TABLE users ADD COLUMN extra_wager_paise INTEGER NOT NULL DEFAULT 0');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code)');

  // Safe migrations for balance snapshots on existing bets table
  const betCols = db.prepare('PRAGMA table_info(bets)').all().map((c) => c.name);
  if (!betCols.includes('balance_before')) {
    db.exec('ALTER TABLE bets ADD COLUMN balance_before INTEGER');
  }
  if (!betCols.includes('balance_after')) {
    db.exec('ALTER TABLE bets ADD COLUMN balance_after INTEGER');
  }

  // Backfill referral codes for existing users missing one
  const missingCodeUsers = db.prepare('SELECT id FROM users WHERE referral_code IS NULL').all();
  for (const u of missingCodeUsers) {
    db.prepare('UPDATE users SET referral_code = ? WHERE id = ?').run(generateReferralCode(), u.id);
  }

  const now = Date.now();

  // Seed default admin & demo accounts if missing
  const ensureUser = (username, contact, password, role, initialBalancePaise) => {
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (!existing) {
      const hash = bcrypt.hashSync(password, 10);
      const info = db
        .prepare('INSERT INTO users (username, contact, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(username, contact, hash, role, now);
      db.prepare('INSERT INTO wallets (user_id, balance, locked_balance, updated_at) VALUES (?, ?, 0, ?)').run(
        info.lastInsertRowid,
        initialBalancePaise,
        now
      );
      if (initialBalancePaise > 0) {
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
           VALUES (?, 'deposit', ?, 'completed', 'sandbox', ?, 'Initial demo welcome credit', ?, ?)`
        ).run(info.lastInsertRowid, initialBalancePaise, `WELCOME-${info.lastInsertRowid}`, now, now);
      }
    }
  };

  ensureUser('demo', 'demo@veer.game', 'demo123', 'user', 100000); // ₹1,000.00
  ensureUser('admin', 'admin@veer.game', 'admin123', 'admin', 500000); // ₹5,000.00
}

export function generateReferralCode() {
  for (let i = 0; i < 10; i++) {
    const code = 'DG' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const exists = db.prepare('SELECT id FROM users WHERE referral_code = ?').get(code);
    if (!exists) return code;
  }
  return 'DG' + Date.now().toString(36).toUpperCase().slice(-6);
}

export function grantReferralDepositBonusIfEligible(userId, now = Date.now()) {
  const user = db.prepare('SELECT id, referred_by FROM users WHERE id = ?').get(userId);
  if (!user || !user.referred_by) return;

  const realDeposited = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'deposit' AND status = 'completed'
         AND method NOT IN ('checkin', 'sandbox', 'vip_levelup', 'vip_monthly', 'vip_rebate', 'referral')`
    )
    .get(userId).total;

  if (realDeposited < 99900) return;

  const alreadyGranted = db
    .prepare("SELECT id FROM referral_commissions WHERE referred_user_id = ? AND source_type = 'deposit_bonus' LIMIT 1")
    .get(userId);
  if (alreadyGranted) return;

  const l1BonusPaise = 50000; // ₹500.00 L1 first-deposit referral bonus
  db.prepare(
    `INSERT INTO referral_commissions (referrer_id, referred_user_id, level, source_type, source_amount, commission_amount, claimed, created_at)
     VALUES (?, ?, 1, 'deposit_bonus', ?, ?, 0, ?)`
  ).run(user.referred_by, userId, realDeposited, l1BonusPaise, now);

  // Level 2 network deposit bonus (₹150.00)
  const l1User = db.prepare('SELECT referred_by FROM users WHERE id = ?').get(user.referred_by);
  if (l1User?.referred_by) {
    const l2BonusPaise = 15000;
    db.prepare(
      `INSERT INTO referral_commissions (referrer_id, referred_user_id, level, source_type, source_amount, commission_amount, claimed, created_at)
       VALUES (?, ?, 2, 'deposit_bonus', ?, ?, 0, ?)`
    ).run(l1User.referred_by, userId, realDeposited, l2BonusPaise, now);
  }
}

export function getWallet(userId) {
  const wallet = db.prepare('SELECT user_id, balance, locked_balance, updated_at FROM wallets WHERE user_id = ?').get(userId);
  if (!wallet) return null;
  const user = db.prepare('SELECT role, extra_wager_paise FROM users WHERE id = ?').get(userId);
  const realDepositedPaise = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'deposit' AND status = 'completed'
         AND method NOT IN ('checkin', 'sandbox', 'vip_levelup', 'vip_monthly', 'vip_rebate', 'referral')`
    )
    .get(userId).total;

  const totalWageredPaise = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND type = 'bet'")
    .get(userId).total;

  const extraWagerPaise = Number(user?.extra_wager_paise || 0);
  const requiredWagerPaise = Math.max(0, realDepositedPaise + extraWagerPaise);
  const remainingWagerPaise = Math.max(0, requiredWagerPaise - totalWageredPaise);
  const canWithdraw = user?.role === 'admin' || (totalWageredPaise > 0 && remainingWagerPaise === 0);

  return {
    ...wallet,
    real_deposited: realDepositedPaise,
    extra_wager: extraWagerPaise,
    required_wager: requiredWagerPaise,
    total_wagered: totalWageredPaise,
    remaining_wager: remainingWagerPaise,
    can_play: user?.role === 'admin' || realDepositedPaise >= 99900,
    can_withdraw: canWithdraw,
  };
}

export function getAppSetting(key, defaultValue = '') {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  return row ? row.value : defaultValue;
}

export function setAppSetting(key, value) {
  const now = Date.now();
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, String(value), now);
}

export function recordBetCommissions(userId, totalPaise, now = Date.now()) {
  const bettor = db.prepare('SELECT referred_by FROM users WHERE id = ?').get(userId);
  if (!bettor?.referred_by) return;

  const l1Comm = Math.floor(totalPaise * 0.05);
  if (l1Comm > 0) {
    db.prepare(
      `INSERT INTO referral_commissions (referrer_id, referred_user_id, level, source_type, source_amount, commission_amount, claimed, created_at)
       VALUES (?, ?, 1, 'bet_commission', ?, ?, 0, ?)`
    ).run(bettor.referred_by, userId, totalPaise, l1Comm, now);
  }

  const l1User = db.prepare('SELECT referred_by FROM users WHERE id = ?').get(bettor.referred_by);
  if (l1User?.referred_by) {
    const l2Comm = Math.floor(totalPaise * 0.02);
    if (l2Comm > 0) {
      db.prepare(
        `INSERT INTO referral_commissions (referrer_id, referred_user_id, level, source_type, source_amount, commission_amount, claimed, created_at)
         VALUES (?, ?, 2, 'bet_commission', ?, ?, 0, ?)`
      ).run(l1User.referred_by, userId, totalPaise, l2Comm, now);
    }
  }
}

export function runAtomic(fn) {
  const tx = db.transaction(fn);
  return tx.immediate();
}

export default db;
