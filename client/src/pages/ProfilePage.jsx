import React, { useEffect, useState } from 'react';
import {
  FcSafe,
  FcDonate,
  FcMoneyTransfer,
  FcVip,
  FcClock,
  FcTodoList,
  FcCurrencyExchange,
  FcDebt,
  FcConferenceCall,
  FcStatistics,
  FcOnlineSupport,
} from 'react-icons/fc';
import {
  FaShieldHalved,
  FaRightFromBracket,
  FaChevronRight,
  FaCrown,
  FaRotate,
  FaCopy,
  FaCheck,
  FaGift,
  FaLock,
  FaVolumeHigh,
  FaVolumeXmark,
} from 'react-icons/fa6';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const VIP_TIERS = [
  { level: 0, name: 'Explorer', min: 0 },
  { level: 1, name: 'Bronze', min: 50000 },
  { level: 2, name: 'Silver', min: 200000 },
  { level: 3, name: 'Gold', min: 500000 },
  { level: 4, name: 'Platinum', min: 1500000 },
  { level: 5, name: 'Diamond', min: 5000000 },
];

function getVipInfo(wagerPaise) {
  let current = VIP_TIERS[0];
  for (const t of VIP_TIERS) {
    if (wagerPaise >= t.min) current = t;
  }
  const next = VIP_TIERS.find((t) => t.level === current.level + 1) || null;
  const pct = next
    ? Math.min(100, Math.max(0, Math.round(((wagerPaise - current.min) / (next.min - current.min)) * 100)))
    : 100;
  return { current, next, pct };
}

export default function ProfilePage({
  onOpenAuth,
  onOpenHowToPlay,
  onOpenDeposit,
  onOpenWithdraw,
  onOpenAdmin,
  onOpenReferral,
  onOpenWallet,
  onOpenLedger,
  onOpenVip,
  onOpenGame,
}) {
  const { user, wallet, refreshWallet, logout, soundEnabled, setSoundEnabled, notify, vipReadyCount } = useApp();
  const [stats, setStats] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [showStats, setShowStats] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/wallet/stats')
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [user]);

  const handleRefresh = async () => {
    playTone('click', soundEnabled);
    setSpinning(true);
    await refreshWallet();
    setTimeout(() => setSpinning(false), 450);
    if (user) notify('Balance synced', 'success');
  };

  const copyValue = (val, key, label) => {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    playTone('click', soundEnabled);
    notify(`${label} copied!`, 'success');
    setTimeout(() => setCopiedKey(''), 1500);
  };

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] overflow-hidden">
        <div className="relative h-32">
          <img src="/images/vip-banner.jpg" alt="" className="h-full w-full object-cover opacity-50" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1b1d22] via-[#1b1d22]/60 to-transparent" />
        </div>
        <div className="px-6 pb-7 -mt-10 relative z-10 text-center space-y-3">
          <img
            src="/images/avatar.jpg"
            alt="Player"
            className="mx-auto h-16 w-16 rounded-full object-cover ring-4 ring-[#1b1d22] shadow-lg"
          />
          <div>
            <p className="text-base font-black text-white">Welcome to Dubai.Game</p>
            <p className="mt-1 text-xs text-gray-400">
              Sign in to track your balance, VIP cashback, and instant UPI payouts.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white hover:bg-[#15803d] transition"
          >
            Sign In / Register
          </button>
        </div>
      </div>
    );
  }

  const uidDisplay = `26${String(user.id).padStart(6, '0')}`;
  const totalWagered = stats?.total_wagered || 0;
  const { current: vipTier, next: nextVip, pct: vipPct } = getVipInfo(totalWagered);
  const totalBets = stats?.total_bets || 0;
  const wonBets = stats?.won_bets || 0;
  const winRate = totalBets > 0 ? ((wonBets / totalBets) * 100).toFixed(1) : '0.0';
  const needsDeposit = wallet && wallet.can_play === false;

  return (
    <div className="-mx-3 -mt-3 space-y-3.5 pb-6">
      {/* Layered Dark Emerald Hero Banner */}
      <div className="relative overflow-hidden rounded-b-[28px] border-b border-emerald-500/20 px-4 pt-5 pb-16">
        <img
          src="/images/vip-banner.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#16271f]/90 via-[#16181d]/92 to-[#16181d]" />

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="relative shrink-0">
            <img
              src="/images/avatar.jpg"
              alt={user.username}
              className="h-16 w-16 rounded-full object-cover ring-2 ring-emerald-400/60 shadow-lg"
            />
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-gray-950 shadow">
              <FaCrown className="h-2.5 w-2.5" />
              V{vipTier.level}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black uppercase tracking-wide text-white truncate">
                {user.username}
              </h2>
              <span className="rounded-md bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                {vipTier.name}
              </span>
              {user.role === 'admin' && (
                <span className="rounded-md bg-purple-500/25 border border-purple-400/30 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                  Admin
                </span>
              )}
            </div>

            <div className="mt-1.5 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => copyValue(uidDisplay, 'uid', 'UID')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#121316]/90 border border-amber-500/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-300 hover:border-amber-400 transition"
              >
                <span className="text-gray-400">UID</span>
                <span className="font-mono tabular-nums">{uidDisplay}</span>
                {copiedKey === 'uid' ? (
                  <FaCheck className="h-2.5 w-2.5 text-emerald-400" />
                ) : (
                  <FaCopy className="h-2.5 w-2.5 text-amber-400/80" />
                )}
              </button>
              <span className="text-[11px] text-gray-400 truncate">{user.contact}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Balance + VIP Progress + 4 Quick Shortcuts */}
      <div className="px-3 -mt-12 relative z-10 space-y-3">
        <div className="rounded-2xl bg-[#1b1d22] border border-[#2a2e38] p-4 shadow-xl space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                Total Wallet Balance
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-2xl font-black text-white tabular-nums">
                  {formatRupees(wallet?.balance || 0)}
                </span>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="rounded-full bg-[#121316] border border-[#262930] p-1.5 text-gray-400 hover:text-white transition"
                  title="Refresh balance"
                >
                  <FaRotate className={`h-3 w-3 ${spinning ? 'animate-spin text-emerald-400' : ''}`} />
                </button>
              </div>
            </div>

            {wallet?.locked_balance > 0 ? (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/25 px-2.5 py-1.5 text-right">
                <p className="text-[9px] font-bold uppercase text-amber-300">Pending Payout</p>
                <p className="text-xs font-extrabold text-white tabular-nums">
                  {formatRupees(wallet.locked_balance)}
                </p>
              </div>
            ) : needsDeposit ? (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 border border-amber-500/30 px-2.5 py-1.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/25 transition"
              >
                <FaLock className="h-2.5 w-2.5" /> Deposit ₹999+
              </button>
            ) : (
              <span className="rounded-xl bg-emerald-500/15 border border-emerald-500/25 px-2.5 py-1 text-[10px] font-bold text-emerald-400">
                Active Account
              </span>
            )}
          </div>

          {/* 3-Column Compact Account Snapshot */}
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#121316] border border-[#262930] py-2 px-2.5 text-center">
            <div>
              <p className="text-[10px] text-gray-400">Total Bets</p>
              <p className="text-xs font-extrabold text-white tabular-nums">{totalBets}</p>
            </div>
            <div className="border-x border-[#262930]">
              <p className="text-[10px] text-gray-400">Win Rate</p>
              <p className="text-xs font-extrabold text-emerald-400 tabular-nums">{winRate}%</p>
            </div>
            <div>
              <p className="text-[10px] text-gray-400">Biggest Win</p>
              <p className="text-xs font-extrabold text-amber-300 tabular-nums">
                {formatRupees(stats?.biggest_win || 0)}
              </p>
            </div>
          </div>

          {/* VIP Level Progress */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-gray-400">
                {nextVip ? `Progress to VIP${nextVip.level} (${nextVip.name})` : 'Max VIP Tier Reached'}
              </span>
              <span className="font-bold text-amber-300 tabular-nums">{vipPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#121316]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#16a34a] to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.max(4, vipPct)}%` }}
              />
            </div>
          </div>

          {/* 4 Quick Shortcuts */}
          <div className="grid grid-cols-4 gap-2 pt-1 text-center">
            <button
              type="button"
              onClick={onOpenWallet}
              className="group flex flex-col items-center gap-1.5 rounded-xl py-1 hover:bg-white/[0.04] transition"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#121316] border border-[#2a2e38] group-hover:border-emerald-500/40 transition">
                <FcSafe className="h-6 w-6" />
              </div>
              <span className="text-[11px] font-semibold text-gray-200">Wallet</span>
            </button>

            <button
              type="button"
              onClick={onOpenDeposit}
              className="group flex flex-col items-center gap-1.5 rounded-xl py-1 hover:bg-white/[0.04] transition"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#121316] border border-[#2a2e38] group-hover:border-emerald-500/40 transition">
                <FcDonate className="h-6 w-6" />
              </div>
              <span className="text-[11px] font-semibold text-gray-200">Deposit</span>
            </button>

            <button
              type="button"
              onClick={onOpenWithdraw}
              className="group flex flex-col items-center gap-1.5 rounded-xl py-1 hover:bg-white/[0.04] transition"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#121316] border border-[#2a2e38] group-hover:border-emerald-500/40 transition">
                <FcMoneyTransfer className="h-6 w-6" />
              </div>
              <span className="text-[11px] font-semibold text-gray-200">Withdraw</span>
            </button>

            <button
              type="button"
              onClick={onOpenVip}
              className="group relative flex flex-col items-center gap-1.5 rounded-xl py-1 hover:bg-white/[0.04] transition"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#121316] border border-[#2a2e38] group-hover:border-amber-400/50 transition">
                <FcVip className="h-6 w-6" />
              </div>
              {vipReadyCount > 0 && (
                <span className="absolute right-2.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-gray-950">
                  {vipReadyCount}
                </span>
              )}
              <span className="text-[11px] font-semibold text-gray-200">VIP</span>
            </button>
          </div>
        </div>

        {/* 2x2 Quick Records Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenGame}
            className="flex items-center justify-between gap-2 rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:bg-[#22252c] transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#121316] border border-[#262930]">
                <FcClock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">Game History</p>
                <p className="text-[10px] text-gray-400 truncate">WinGo bets</p>
              </div>
            </div>
            <FaChevronRight className="h-3 w-3 shrink-0 text-gray-500" />
          </button>

          <button
            type="button"
            onClick={onOpenLedger}
            className="flex items-center justify-between gap-2 rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:bg-[#22252c] transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#121316] border border-[#262930]">
                <FcTodoList className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">Transactions</p>
                <p className="text-[10px] text-gray-400 truncate">Full ledger</p>
              </div>
            </div>
            <FaChevronRight className="h-3 w-3 shrink-0 text-gray-500" />
          </button>

          <button
            type="button"
            onClick={onOpenDeposit}
            className="flex items-center justify-between gap-2 rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:bg-[#22252c] transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#121316] border border-[#262930]">
                <FcCurrencyExchange className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">Deposit</p>
                <p className="text-[10px] text-gray-400 truncate">Instant UPI QR</p>
              </div>
            </div>
            <FaChevronRight className="h-3 w-3 shrink-0 text-gray-500" />
          </button>

          <button
            type="button"
            onClick={onOpenWallet}
            className="flex items-center justify-between gap-2 rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:bg-[#22252c] transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#121316] border border-[#262930]">
                <FcDebt className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">Withdraw</p>
                <p className="text-[10px] text-gray-400 truncate">Bank &amp; UPI</p>
              </div>
            </div>
            <FaChevronRight className="h-3 w-3 shrink-0 text-gray-500" />
          </button>
        </div>

        {/* Quick Invite & Referral Code Strip */}
        {user.referral_code && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-[#192821] to-[#1b1d22] border border-emerald-500/25 p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#121316] border border-[#262930]">
                <FcConferenceCall className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-white truncate">Invite Code: {user.referral_code}</p>
                <p className="text-[10px] font-semibold text-emerald-400 truncate">
                  Earn ₹250 + 3% commission per friend
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyValue(user.referral_code, 'ref', 'Referral code')}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#16a34a] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803d] transition"
            >
              {copiedKey === 'ref' ? <FaCheck className="h-3 w-3" /> : <FaCopy className="h-3 w-3" />}
              <span>{copiedKey === 'ref' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        )}

        {/* Service Center & Settings List */}
        <div className="rounded-xl bg-[#1b1d22] border border-[#262930] overflow-hidden">
          <div className="px-4 py-2 border-b border-[#262930] bg-[#16181d]/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Account &amp; Services
            </span>
          </div>

          <div className="divide-y divide-[#262930]">
            {user.role === 'admin' && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-bold text-purple-300 hover:bg-white/[0.03]"
              >
                <span className="flex items-center gap-3">
                  <FaShieldHalved className="h-4 w-4 text-purple-400" />
                  Admin Control Panel
                </span>
                <FaChevronRight className="h-3.5 w-3.5 text-purple-300" />
              </button>
            )}

            {onOpenReferral && (
              <button
                type="button"
                onClick={onOpenReferral}
                className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
              >
                <span className="flex items-center gap-3">
                  <FcConferenceCall className="h-5 w-5" />
                  Promotion &amp; Referrals
                </span>
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                  ₹250 + 3% <FaChevronRight className="h-3 w-3 text-gray-500" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenVip}
              className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3">
                <FaGift className="h-4 w-4 text-amber-400" />
                Gifts &amp; Daily Check-In
              </span>
              <span className="flex items-center gap-1.5">
                {vipReadyCount > 0 && (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-gray-950">
                    {vipReadyCount} ready
                  </span>
                )}
                <FaChevronRight className="h-3 w-3 text-gray-500" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowStats((s) => !s)}
              className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3">
                <FcStatistics className="h-5 w-5" />
                Detailed Game Statistics
              </span>
              <FaChevronRight
                className={`h-3 w-3 text-gray-500 transition-transform ${showStats ? 'rotate-90' : ''}`}
              />
            </button>

            {showStats && (
              <div className="grid grid-cols-2 gap-2 bg-[#16181d] p-3">
                <div className="rounded-lg bg-[#121316] border border-[#262930] p-2.5">
                  <p className="text-[10px] text-gray-400">Total Bets</p>
                  <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">{totalBets}</p>
                </div>
                <div className="rounded-lg bg-[#121316] border border-[#262930] p-2.5">
                  <p className="text-[10px] text-gray-400">Wins / Rate</p>
                  <p className="mt-0.5 text-sm font-extrabold text-emerald-400 tabular-nums">
                    {wonBets} ({winRate}%)
                  </p>
                </div>
                <div className="rounded-lg bg-[#121316] border border-[#262930] p-2.5">
                  <p className="text-[10px] text-gray-400">Total Wagered</p>
                  <p className="mt-0.5 text-xs font-extrabold text-white tabular-nums">
                    {formatRupees(totalWagered)}
                  </p>
                </div>
                <div className="rounded-lg bg-[#121316] border border-[#262930] p-2.5">
                  <p className="text-[10px] text-gray-400">Total Won</p>
                  <p className="mt-0.5 text-xs font-extrabold text-amber-300 tabular-nums">
                    {formatRupees(stats?.total_won || 0)}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3">
                {soundEnabled ? (
                  <FaVolumeHigh className="h-4 w-4 text-emerald-400" />
                ) : (
                  <FaVolumeXmark className="h-4 w-4 text-gray-500" />
                )}
                Sound &amp; Alerts
              </span>
              <span
                className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                  soundEnabled ? 'bg-[#16a34a] justify-end' : 'bg-[#262930] justify-start'
                }`}
              >
                <span className="h-4 w-4 rounded-full bg-white shadow" />
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenHowToPlay}
              className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3">
                <FcOnlineSupport className="h-5 w-5" />
                Support &amp; Fair-Play Rules
              </span>
              <FaChevronRight className="h-3 w-3 text-gray-500" />
            </button>
          </div>
        </div>

        {/* Clean Dedicated Log Out Button */}
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1b1d22] border border-rose-500/30 py-3 text-xs font-extrabold text-rose-400 hover:bg-rose-500/10 transition"
        >
          <FaRightFromBracket className="h-3.5 w-3.5" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );
}
