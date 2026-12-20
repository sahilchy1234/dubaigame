import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, 'bigsmall.db');

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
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

    CREATE INDEX IF NOT EXISTS idx_rounds_room_status ON rounds(room, status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_bets_user_room ON bets(user_id, room, id DESC);
    CREATE INDEX IF NOT EXISTS idx_bets_round ON bets(round_id);
    CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, id DESC);
  `);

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

export function getWallet(userId) {
  const wallet = db.prepare('SELECT user_id, balance, locked_balance, updated_at FROM wallets WHERE user_id = ?').get(userId);
  if (!wallet) return null;
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(userId);
  const realDepositedPaise = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'deposit' AND status = 'completed'
         AND method NOT IN ('checkin', 'sandbox', 'vip_levelup', 'vip_monthly', 'vip_rebate')`
    )
    .get(userId).total;

  return {
    ...wallet,
    real_deposited: realDepositedPaise,
    can_play: user?.role === 'admin' || realDepositedPaise >= 20000,
  };
}

export function runAtomic(fn) {
  const tx = db.transaction(fn);
  return tx.immediate();
}

export default db;
