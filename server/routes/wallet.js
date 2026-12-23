import express from 'express';
import crypto from 'crypto';
import db, { getWallet, runAtomic } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);

router.get('/balance', (req, res) => {
  const wallet = getWallet(req.user.id);
  res.json({ wallet });
});

router.get('/stats', (req, res) => {
  const uid = req.user.id;
  const txAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'deposit' AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_deposited,
        COALESCE(SUM(CASE WHEN type = 'withdraw' AND status = 'completed' THEN amount ELSE 0 END), 0) AS total_withdrawn,
        COALESCE(SUM(CASE WHEN type = 'bet' THEN amount ELSE 0 END), 0) AS total_wagered,
        COALESCE(SUM(CASE WHEN type = 'win' THEN amount ELSE 0 END), 0) AS total_won
       FROM transactions WHERE user_id = ?`
    )
    .get(uid);

  const betAgg = db
    .prepare(
      `SELECT
        COUNT(*) AS total_bets,
        COALESCE(SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END), 0) AS won_bets,
        COALESCE(MAX(payout_amount), 0) AS biggest_win
       FROM bets WHERE user_id = ?`
    )
    .get(uid);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const checkedInToday = Boolean(
    db
      .prepare("SELECT id FROM transactions WHERE user_id = ? AND method = 'checkin' AND created_at >= ? LIMIT 1")
      .get(uid, todayStart.getTime())
  );

  res.json({
    stats: {
      ...txAgg,
      ...betAgg,
      checkedInToday,
    },
  });
});

export const VIP_TIERS = [
  { level: 0, name: 'Explorer', badge: 'VIP 0', wagerPaise: 0, levelUpPaise: 0, monthlyPaise: 0, rebateRate: 0.001, withdrawLimit: '₹25K/day', payoutSpeed: 'Standard' },
  { level: 1, name: 'Bronze', badge: 'VIP 1', wagerPaise: 50000, levelUpPaise: 5000, monthlyPaise: 2500, rebateRate: 0.0015, withdrawLimit: '₹50K/day', payoutSpeed: 'Fast' },
  { level: 2, name: 'Silver', badge: 'VIP 2', wagerPaise: 200000, levelUpPaise: 15000, monthlyPaise: 8000, rebateRate: 0.0025, withdrawLimit: '₹1L/day', payoutSpeed: 'Priority' },
  { level: 3, name: 'Gold', badge: 'VIP 3', wagerPaise: 500000, levelUpPaise: 40000, monthlyPaise: 20000, rebateRate: 0.004, withdrawLimit: '₹2L/day', payoutSpeed: 'Express' },
  { level: 4, name: 'Platinum', badge: 'VIP 4', wagerPaise: 1500000, levelUpPaise: 100000, monthlyPaise: 50000, rebateRate: 0.006, withdrawLimit: '₹5L/day', payoutSpeed: 'VIP Queue' },
  { level: 5, name: 'Dubai Diamond', badge: 'VIP 5', wagerPaise: 5000000, levelUpPaise: 300000, monthlyPaise: 150000, rebateRate: 0.01, withdrawLimit: 'Unlimited', payoutSpeed: 'Instant' },
];

const STREAK_REWARDS_PAISE = [2500, 3500, 5000, 6500, 8000, 10000, 15000];

function getMonthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function getTodayStartTs() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function computeVipSnapshot(uid) {
  const totalWagered = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND type = 'bet'")
    .get(uid).total;

  let currentTier = VIP_TIERS[0];
  for (const t of VIP_TIERS) {
    if (totalWagered >= t.wagerPaise) currentTier = t;
  }
  const nextTier = VIP_TIERS.find((t) => t.level === currentTier.level + 1) || null;
  const progress = nextTier
    ? Math.min(100, Math.max(0, ((totalWagered - currentTier.wagerPaise) / (nextTier.wagerPaise - currentTier.wagerPaise)) * 100))
    : 100;

  // Check claimed level-up bonuses
  const claimedRows = db
    .prepare("SELECT reference_id FROM transactions WHERE user_id = ? AND method = 'vip_levelup'")
    .all(uid);
  const claimedLevels = new Set(claimedRows.map((r) => r.reference_id));

  const tiers = VIP_TIERS.map((t) => {
    const unlocked = totalWagered >= t.wagerPaise;
    const refKey = `VIP-LVL-${uid}-${t.level}`;
    const levelUpClaimed = claimedLevels.has(refKey);
    return {
      ...t,
      unlocked,
      levelUpClaimed,
      canClaimLevelUp: unlocked && t.levelUpPaise > 0 && !levelUpClaimed,
    };
  });

  // Monthly salary
  const monthKey = getMonthKey();
  const monthlyRef = `VIP-MON-${uid}-${monthKey}`;
  const claimedThisMonth = Boolean(
    db.prepare("SELECT id FROM transactions WHERE user_id = ? AND method = 'vip_monthly' AND reference_id = ? LIMIT 1").get(uid, monthlyRef)
  );

  // Daily betting rebate
  const todayStart = getTodayStartTs();
  const todayWageredPaise = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND type = 'bet' AND created_at >= ?")
    .get(uid, todayStart).total;
  const claimedRebateTodayPaise = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND method = 'vip_rebate' AND created_at >= ?")
    .get(uid, todayStart).total;
  const earnedRebateTodayPaise = Math.floor(todayWageredPaise * currentTier.rebateRate);
  const availableRebatePaise = Math.max(0, earnedRebateTodayPaise - claimedRebateTodayPaise);

  // Check-in streak (last 7 check-ins)
  const checkins = db
    .prepare("SELECT created_at FROM transactions WHERE user_id = ? AND method = 'checkin' ORDER BY created_at DESC LIMIT 7")
    .all(uid);
  const checkedInToday = checkins.some((c) => c.created_at >= todayStart);
  const streakCount = Math.min(7, checkins.length);
  const nextStreakDay = checkedInToday ? Math.max(1, streakCount) : Math.min(7, streakCount + 1);

  // Recent VIP rewards history
  const vipHistory = db
    .prepare(
      "SELECT id, amount, method, reference_id, note, created_at FROM transactions WHERE user_id = ? AND method IN ('vip_levelup', 'vip_monthly', 'vip_rebate', 'checkin') ORDER BY id DESC LIMIT 15"
    )
    .all(uid);

  const totalVipRewardsPaise = db
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND method IN ('vip_levelup', 'vip_monthly', 'vip_rebate', 'checkin')"
    )
    .get(uid).total;

  return {
    totalWagered,
    exp: Math.floor(totalWagered / 100),
    currentTier,
    nextTier,
    progress,
    tiers,
    monthly: {
      monthKey,
      amountPaise: currentTier.monthlyPaise,
      claimedThisMonth,
      canClaim: currentTier.monthlyPaise > 0 && !claimedThisMonth,
    },
    rebate: {
      ratePct: +(currentTier.rebateRate * 100).toFixed(2),
      todayWageredPaise,
      earnedTodayPaise: earnedRebateTodayPaise,
      claimedTodayPaise: claimedRebateTodayPaise,
      availablePaise: availableRebatePaise,
      canClaim: availableRebatePaise >= 100, // minimum ₹1.00
    },
    checkin: {
      checkedInToday,
      streakCount,
      nextStreakDay,
      rewardsPaise: STREAK_REWARDS_PAISE,
      nextRewardPaise: STREAK_REWARDS_PAISE[Math.min(6, Math.max(0, nextStreakDay - 1))],
    },
    totalVipRewardsPaise,
    vipHistory,
  };
}

router.get('/vip', (req, res) => {
  res.json({ vip: computeVipSnapshot(req.user.id) });
});

router.post('/vip/claim-levelup', (req, res) => {
  const uid = req.user.id;
  const level = Number(req.body?.level);
  const tier = VIP_TIERS.find((t) => t.level === level);
  if (!tier || tier.levelUpPaise <= 0) {
    return res.status(400).json({ error: 'Invalid VIP tier' });
  }

  const now = Date.now();
  const refKey = `VIP-LVL-${uid}-${tier.level}`;

  try {
    const result = runAtomic(() => {
      const totalWagered = db
        .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM transactions WHERE user_id = ? AND type = 'bet'")
        .get(uid).total;
      if (totalWagered < tier.wagerPaise) {
        throw new Error('TIER_LOCKED');
      }

      const exists = db
        .prepare("SELECT id FROM transactions WHERE user_id = ? AND method = 'vip_levelup' AND reference_id = ? LIMIT 1")
        .get(uid, refKey);
      if (exists) {
        throw new Error('ALREADY_CLAIMED');
      }

      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        tier.levelUpPaise,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'deposit', ?, 'completed', 'vip_levelup', ?, ?, ?, ?)`
      ).run(uid, tier.levelUpPaise, refKey, `${tier.badge} (${tier.name}) level-up bonus`, now, now);

      return { wallet: getWallet(uid), rewardPaise: tier.levelUpPaise, vip: computeVipSnapshot(uid) };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'TIER_LOCKED') return res.status(400).json({ error: 'Wager requirement not met for this tier' });
    if (err.message === 'ALREADY_CLAIMED') return res.status(400).json({ error: 'Level-up bonus already claimed' });
    throw err;
  }
});

router.post('/vip/claim-monthly', (req, res) => {
  const uid = req.user.id;
  const now = Date.now();
  const monthKey = getMonthKey();
  const monthlyRef = `VIP-MON-${uid}-${monthKey}`;

  try {
    const result = runAtomic(() => {
      const snap = computeVipSnapshot(uid);
      if (snap.currentTier.monthlyPaise <= 0) {
        throw new Error('NO_REWARD');
      }
      if (snap.monthly.claimedThisMonth) {
        throw new Error('ALREADY_CLAIMED');
      }

      const rewardPaise = snap.currentTier.monthlyPaise;
      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        rewardPaise,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'deposit', ?, 'completed', 'vip_monthly', ?, ?, ?, ?)`
      ).run(uid, rewardPaise, monthlyRef, `${snap.currentTier.badge} monthly salary (${monthKey})`, now, now);

      return { wallet: getWallet(uid), rewardPaise, vip: computeVipSnapshot(uid) };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'NO_REWARD') return res.status(400).json({ error: 'Reach VIP 1 (₹500 wagered) to unlock monthly salary' });
    if (err.message === 'ALREADY_CLAIMED') return res.status(400).json({ error: 'Monthly salary already claimed this month' });
    throw err;
  }
});

router.post('/vip/claim-rebate', (req, res) => {
  const uid = req.user.id;
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const snap = computeVipSnapshot(uid);
      const rewardPaise = snap.rebate.availablePaise;
      if (rewardPaise < 100) {
        throw new Error('BELOW_MIN');
      }

      const refKey = `VIP-REB-${uid}-${now}`;
      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        rewardPaise,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'deposit', ?, 'completed', 'vip_rebate', ?, ?, ?, ?)`
      ).run(uid, rewardPaise, refKey, `${snap.currentTier.badge} instant betting rebate (${snap.rebate.ratePct}%)`, now, now);

      return { wallet: getWallet(uid), rewardPaise, vip: computeVipSnapshot(uid) };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'BELOW_MIN') return res.status(400).json({ error: 'Minimum ₹1.00 rebate required to claim' });
    throw err;
  }
});

router.post('/checkin', (req, res) => {
  const uid = req.user.id;
  const todayStart = getTodayStartTs();
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const existing = db
        .prepare("SELECT id FROM transactions WHERE user_id = ? AND method = 'checkin' AND created_at >= ? LIMIT 1")
        .get(uid, todayStart);
      if (existing) {
        throw new Error('ALREADY_CLAIMED');
      }

      const prevCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM transactions WHERE user_id = ? AND method = 'checkin'")
        .get(uid).cnt;
      const dayIdx = Math.min(6, prevCount % 7);
      const rewardPaise = STREAK_REWARDS_PAISE[dayIdx];

      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        rewardPaise,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'deposit', ?, 'completed', 'checkin', ?, ?, ?, ?)`
      ).run(uid, rewardPaise, `CHK-${uid}-${todayStart}`, `Daily check-in Day ${dayIdx + 1} reward`, now, now);

      return { wallet: getWallet(uid), rewardPaise, vip: computeVipSnapshot(uid) };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'ALREADY_CLAIMED') {
      return res.status(400).json({ error: 'Daily check-in already claimed today' });
    }
    throw err;
  }
});

router.get('/transactions', (req, res) => {
  const type = req.query.type;
  const limit = Math.min(Number(req.query.limit) || 50, 100);

  let rows;
  if (type && type !== 'all') {
    rows = db
      .prepare('SELECT * FROM transactions WHERE user_id = ? AND type = ? ORDER BY id DESC LIMIT ?')
      .all(req.user.id, type, limit);
  } else {
    rows = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT ?').all(req.user.id, limit);
  }
  res.json({ transactions: rows });
});

router.post('/deposit', (req, res) => {
  const { amountInRupees, method = 'upi', referenceId, instantSandbox = false } = req.body || {};
  const rupees = Number(amountInRupees);
  if (!Number.isFinite(rupees) || rupees < 999 || rupees > 100000) {
    return res.status(400).json({ error: 'Deposit amount must be between ₹999 and ₹1,00,000' });
  }

  const amountPaise = Math.round(rupees * 100);
  const allowedMethods = ['upi', 'bank', 'sandbox'];
  const cleanMethod = allowedMethods.includes(method) ? method : 'upi';
  const ref =
    referenceId && String(referenceId).trim().length >= 4
      ? String(referenceId).trim()
      : `UTR${crypto.randomInt(100000000, 999999999)}`;

  if (!instantSandbox && cleanMethod !== 'sandbox' && (!referenceId || String(referenceId).trim().length < 6)) {
    return res.status(400).json({ error: 'Please enter a valid 6+ character UTR / Transaction Reference' });
  }

  const isInstant = Boolean(instantSandbox) || cleanMethod === 'sandbox';
  const status = isInstant ? 'completed' : 'pending';
  const now = Date.now();

  const result = runAtomic(() => {
    const info = db
      .prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'deposit', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user.id,
        amountPaise,
        status,
        cleanMethod,
        ref,
        isInstant ? 'Instant sandbox deposit' : `Deposit via ${cleanMethod.toUpperCase()} (pending verification)`,
        now,
        now
      );

    if (isInstant) {
      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        amountPaise,
        now,
        req.user.id
      );
    }

    return {
      transaction: db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid),
      wallet: getWallet(req.user.id),
    };
  });

  res.json(result);
});

router.get('/accounts', (req, res) => {
  const accounts = db
    .prepare('SELECT * FROM withdraw_accounts WHERE user_id = ? ORDER BY id DESC')
    .all(req.user.id);
  res.json({ accounts });
});

router.post('/accounts', (req, res) => {
  const { method, label, upiId, bankName, accountNumber, ifsc, holderName } = req.body || {};
  if (!['upi', 'bank'].includes(method)) {
    return res.status(400).json({ error: 'Invalid payout method' });
  }
  if (method === 'upi' && (!upiId || !String(upiId).includes('@'))) {
    return res.status(400).json({ error: 'Please enter a valid UPI ID (e.g., name@upi)' });
  }
  if (method === 'bank' && (!bankName || !accountNumber || !ifsc || !holderName)) {
    return res.status(400).json({ error: 'All bank account fields are required' });
  }

  const now = Date.now();
  const displayLabel =
    label || (method === 'upi' ? `UPI (${upiId})` : `${bankName} ••••${String(accountNumber).slice(-4)}`);

  const info = db
    .prepare(
      `INSERT INTO withdraw_accounts (user_id, method, label, upi_id, bank_name, account_number, ifsc, holder_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      method,
      displayLabel,
      upiId || null,
      bankName || null,
      accountNumber || null,
      ifsc ? String(ifsc).toUpperCase() : null,
      holderName || null,
      now
    );

  const account = db.prepare('SELECT * FROM withdraw_accounts WHERE id = ?').get(info.lastInsertRowid);
  res.json({ account });
});

router.post('/withdraw', (req, res) => {
  const { amountInRupees, accountId, instantSandbox = false } = req.body || {};
  const rupees = Number(amountInRupees);
  if (!Number.isFinite(rupees) || rupees < 100 || rupees > 50000) {
    return res.status(400).json({ error: 'Withdrawal amount must be between ₹100 and ₹50,000' });
  }

  const account = db
    .prepare('SELECT * FROM withdraw_accounts WHERE id = ? AND user_id = ?')
    .get(Number(accountId), req.user.id);
  if (!account) {
    return res.status(400).json({ error: 'Please select or add a valid withdrawal account' });
  }

  const amountPaise = Math.round(rupees * 100);
  const now = Date.now();
  const ref = `WD${crypto.randomInt(100000000, 999999999)}`;

  try {
    const result = runAtomic(() => {
      const wallet = getWallet(req.user.id);
      if (!wallet || wallet.balance < amountPaise) {
        throw new Error('INSUFFICIENT_BALANCE');
      }

      const status = instantSandbox ? 'completed' : 'pending';
      if (instantSandbox) {
        db.prepare('UPDATE wallets SET balance = balance - ?, updated_at = ? WHERE user_id = ?').run(
          amountPaise,
          now,
          req.user.id
        );
      } else {
        db.prepare(
          'UPDATE wallets SET balance = balance - ?, locked_balance = locked_balance + ?, updated_at = ? WHERE user_id = ?'
        ).run(amountPaise, amountPaise, now, req.user.id);
      }

      const info = db
        .prepare(
          `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, meta_json, created_at, updated_at)
           VALUES (?, 'withdraw', ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user.id,
          amountPaise,
          status,
          account.method,
          ref,
          `Withdraw to ${account.label}`,
          JSON.stringify({ accountId: account.id, label: account.label }),
          now,
          now
        );

      return {
        transaction: db.prepare('SELECT * FROM transactions WHERE id = ?').get(info.lastInsertRowid),
        wallet: getWallet(req.user.id),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'INSUFFICIENT_BALANCE') {
      return res.status(400).json({ error: 'Insufficient wallet balance' });
    }
    throw err;
  }
});

function buildReferralSnapshot(uid) {
  const userRow = db.prepare('SELECT id, referral_code FROM users WHERE id = ?').get(uid);
  const todayStart = getTodayStartTs();

  const l1Users = db
    .prepare(
      `SELECT u.id, u.username, u.created_at,
        COALESCE((SELECT SUM(amount) FROM transactions WHERE user_id = u.id AND type = 'bet'), 0) AS total_wagered,
        COALESCE((SELECT SUM(amount) FROM transactions WHERE user_id = u.id AND type = 'deposit' AND status = 'completed' AND method NOT IN ('checkin','sandbox','vip_levelup','vip_monthly','vip_rebate','referral')), 0) AS real_deposited
       FROM users u
       WHERE u.referred_by = ?
       ORDER BY u.id DESC`
    )
    .all(uid);

  const l2Count = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM users WHERE referred_by IN (SELECT id FROM users WHERE referred_by = ?)`
    )
    .get(uid).cnt;

  const commAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(commission_amount), 0) AS total_earned,
        COALESCE(SUM(CASE WHEN claimed = 1 THEN commission_amount ELSE 0 END), 0) AS total_claimed,
        COALESCE(SUM(CASE WHEN claimed = 0 THEN commission_amount ELSE 0 END), 0) AS claimable,
        COALESCE(SUM(CASE WHEN created_at >= ? THEN commission_amount ELSE 0 END), 0) AS today_earned
       FROM referral_commissions WHERE referrer_id = ?`
    )
    .get(todayStart, uid);

  const recentCommissions = db
    .prepare(
      `SELECT rc.*, u.username AS from_username
       FROM referral_commissions rc
       JOIN users u ON rc.referred_user_id = u.id
       WHERE rc.referrer_id = ?
       ORDER BY rc.id DESC LIMIT 30`
    )
    .all(uid);

  const qualifiedDepositors = l1Users.filter((u) => u.real_deposited >= 99900).length;
  const teamWageredPaise = l1Users.reduce((sum, u) => sum + u.total_wagered, 0);

  return {
    referralCode: userRow?.referral_code || '',
    totalInvitedL1: l1Users.length,
    totalInvitedL2: l2Count,
    qualifiedDepositors,
    teamWageredPaise,
    totalEarnedPaise: commAgg.total_earned,
    claimedPaise: commAgg.total_claimed,
    claimablePaise: commAgg.claimable,
    todayEarnedPaise: commAgg.today_earned,
    invitedUsers: l1Users.map((u) => ({
      id: u.id,
      username: u.username,
      created_at: u.created_at,
      total_wagered: u.total_wagered,
      qualified: u.real_deposited >= 99900,
    })),
    recentCommissions,
  };
}

router.get('/referral', (req, res) => {
  res.json({ referral: buildReferralSnapshot(req.user.id) });
});

router.post('/referral/claim', (req, res) => {
  const uid = req.user.id;
  const now = Date.now();

  try {
    const result = runAtomic(() => {
      const claimable = db
        .prepare('SELECT COALESCE(SUM(commission_amount), 0) AS total FROM referral_commissions WHERE referrer_id = ? AND claimed = 0')
        .get(uid).total;

      if (claimable < 100) {
        throw new Error('BELOW_MIN');
      }

      db.prepare('UPDATE referral_commissions SET claimed = 1 WHERE referrer_id = ? AND claimed = 0').run(uid);
      db.prepare('UPDATE wallets SET balance = balance + ?, updated_at = ? WHERE user_id = ?').run(
        claimable,
        now,
        uid
      );
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, status, method, reference_id, note, created_at, updated_at)
         VALUES (?, 'deposit', ?, 'completed', 'referral', ?, 'Claimed referral & agent commissions', ?, ?)`
      ).run(uid, claimable, `REF-${uid}-${now}`, now, now);

      return {
        wallet: getWallet(uid),
        claimedPaise: claimable,
        referral: buildReferralSnapshot(uid),
      };
    });

    res.json(result);
  } catch (err) {
    if (err.message === 'BELOW_MIN') {
      return res.status(400).json({ error: 'Minimum ₹1.00 commission required to claim' });
    }
    throw err;
  }
});

export default router;
