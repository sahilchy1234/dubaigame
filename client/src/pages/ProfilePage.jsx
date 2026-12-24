import React, { useEffect, useState } from 'react';
import {
  RiShieldCheckFill,
  RiVolumeUpFill,
  RiVolumeMuteFill,
  RiBookOpenFill,
  RiLogoutBoxRLine,
  RiArrowRightSLine,
  RiArrowDownCircleFill,
  RiArrowUpCircleFill,
  RiWallet3Fill,
  RiTeamFill,
  RiVipCrownFill,
  RiRefreshLine,
  RiFileCopyLine,
  RiCheckLine,
  RiFileList3Fill,
  RiHistoryLine,
  RiBarChartBoxFill,
  RiGiftFill,
  RiNotification3Fill,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

function computeVipLevel(wagerPaise) {
  if (wagerPaise >= 5000000) return 5;
  if (wagerPaise >= 1500000) return 4;
  if (wagerPaise >= 500000) return 3;
  if (wagerPaise >= 200000) return 2;
  if (wagerPaise >= 50000) return 1;
  return 0;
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
  const [copiedUid, setCopiedUid] = useState(false);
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
    if (user) notify('Balance refreshed', 'success');
  };

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-8 text-center space-y-3">
        <img
          src="/images/avatar.jpg"
          alt="Player"
          className="mx-auto h-16 w-16 rounded-full object-cover ring-2 ring-blue-400/50"
        />
        <p className="text-base font-bold text-white">Welcome to Dubai.Game</p>
        <p className="text-xs text-blue-200/80">Sign in to view your account, VIP level, and wallet.</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-xl bg-[#3b82f6] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#2563eb]"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const uidDisplay = `26${String(user.id).padStart(6, '0')}`;
  const vipLevel = computeVipLevel(stats?.total_wagered || 0);
  const totalBets = stats?.total_bets || 0;
  const wonBets = stats?.won_bets || 0;
  const winRate = totalBets > 0 ? ((wonBets / totalBets) * 100).toFixed(1) : '0.0';

  const copyUid = () => {
    navigator.clipboard?.writeText(uidDisplay);
    setCopiedUid(true);
    playTone('click', soundEnabled);
    notify('UID copied!', 'success');
    setTimeout(() => setCopiedUid(false), 1500);
  };

  return (
    <div className="-mx-3 -mt-3 space-y-3.5 pb-4">
      {/* Curved Cobalt-Blue Profile Header (Matching Screenshot 1) */}
      <div className="navy-hero-grad rounded-b-3xl px-4 pt-5 pb-14">
        <div className="flex items-center gap-3.5">
          <img
            src="/images/avatar.jpg"
            alt={user.username}
            className="h-16 w-16 rounded-full object-cover ring-2 ring-white/40 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black uppercase tracking-wide text-white truncate">
                {user.username}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold text-white">
                <RiVipCrownFill className="h-3 w-3 text-amber-300" />
                VIP{vipLevel}
              </span>
              {user.role === 'admin' && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-purple-500/35 px-2 py-0.5 text-[10px] font-bold text-purple-100">
                  Admin
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={copyUid}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm"
            >
              <span>UID</span>
              <span className="opacity-70">|</span>
              <span className="font-mono tabular-nums">{uidDisplay}</span>
              {copiedUid ? <RiCheckLine className="h-3 w-3" /> : <RiFileCopyLine className="h-3 w-3" />}
            </button>

            <p className="mt-1.5 text-[11px] text-blue-100/80">
              {user.contact}
            </p>
          </div>
        </div>
      </div>

      {/* Floating Total Balance + 4-Column Quick Action Card */}
      <div className="px-3 -mt-12 space-y-3">
        <div className="rounded-2xl bg-[#252c64] border border-[#354085] p-4 shadow-lg">
          <p className="text-xs font-medium text-blue-200/80">Total balance</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-2xl font-black text-white tabular-nums">
              {formatRupees(wallet?.balance || 0)}
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              className="rounded-full p-1 text-blue-200/70 hover:bg-white/10 hover:text-white transition"
              title="Refresh balance"
            >
              <RiRefreshLine className={`h-4 w-4 ${spinning ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-2 text-center">
            <button
              type="button"
              onClick={onOpenWallet}
              className="flex flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-white/5 transition"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                <RiWallet3Fill className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-semibold text-blue-100">Wallet</span>
            </button>

            <button
              type="button"
              onClick={onOpenDeposit}
              className="flex flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-white/5 transition"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                <RiArrowDownCircleFill className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-semibold text-blue-100">Deposit</span>
            </button>

            <button
              type="button"
              onClick={onOpenWithdraw}
              className="flex flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-white/5 transition"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                <RiArrowUpCircleFill className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-semibold text-blue-100">Withdraw</span>
            </button>

            <button
              type="button"
              onClick={onOpenVip}
              className="relative flex flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-white/5 transition"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                <RiVipCrownFill className="h-5 w-5" />
              </div>
              {vipReadyCount > 0 && (
                <span className="absolute right-3 top-1 h-2 w-2 rounded-full bg-amber-400" />
              )}
              <span className="text-[11px] font-semibold text-blue-100">VIP</span>
            </button>
          </div>
        </div>

        {/* 2x2 History Grid (Matching Screenshot 1) */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenGame}
            className="flex items-center gap-3 rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5 text-left hover:bg-[#2b3373] transition"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
              <RiHistoryLine className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">Game History</p>
              <p className="text-[10px] text-blue-200/70 truncate">My game history</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenLedger}
            className="flex items-center gap-3 rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5 text-left hover:bg-[#2b3373] transition"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <RiFileList3Fill className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">Transaction</p>
              <p className="text-[10px] text-blue-200/70 truncate">My transaction history</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenDeposit}
            className="flex items-center gap-3 rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5 text-left hover:bg-[#2b3373] transition"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
              <RiArrowDownCircleFill className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">Deposit</p>
              <p className="text-[10px] text-blue-200/70 truncate">UPI QR quick deposit</p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenWallet}
            className="flex items-center gap-3 rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5 text-left hover:bg-[#2b3373] transition"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <RiArrowUpCircleFill className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">Withdraw</p>
              <p className="text-[10px] text-blue-200/70 truncate">My withdraw history</p>
            </div>
          </button>
        </div>

        {/* Clean Menu List (Matching Screenshot 1) */}
        <div className="rounded-xl bg-[#252c64] border border-[#323b7a] divide-y divide-[#323b7a]">
          {user.role === 'admin' && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-bold text-purple-300 hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3">
                <RiShieldCheckFill className="h-4 w-4 text-purple-400" />
                Admin Control Panel
              </span>
              <RiArrowRightSLine className="h-4 w-4 text-purple-300" />
            </button>
          )}

          {onOpenReferral && (
            <button
              type="button"
              onClick={onOpenReferral}
              className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-3">
                <RiTeamFill className="h-4 w-4 text-sky-400" />
                Promotion &amp; Referrals
              </span>
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                ₹50 + 1% <RiArrowRightSLine className="h-4 w-4 text-blue-200/70" />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenVip}
            className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
          >
            <span className="flex items-center gap-3">
              <RiGiftFill className="h-4 w-4 text-amber-400" />
              Gifts &amp; Daily Check-In
            </span>
            <span className="flex items-center gap-1">
              {vipReadyCount > 0 && (
                <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                  {vipReadyCount}
                </span>
              )}
              <RiArrowRightSLine className="h-4 w-4 text-blue-200/70" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowStats((s) => !s)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
          >
            <span className="flex items-center gap-3">
              <RiBarChartBoxFill className="h-4 w-4 text-blue-400" />
              Game statistics
            </span>
            <RiArrowRightSLine
              className={`h-4 w-4 text-blue-200/70 transition-transform ${showStats ? 'rotate-90' : ''}`}
            />
          </button>

          {showStats && (
            <div className="grid grid-cols-2 gap-2 bg-[#1c2252] p-3">
              <div className="rounded-lg bg-[#252c64] p-2.5">
                <p className="text-[10px] text-blue-200/70">Total Bets</p>
                <p className="mt-0.5 text-sm font-extrabold text-white tabular-nums">{totalBets}</p>
              </div>
              <div className="rounded-lg bg-[#252c64] p-2.5">
                <p className="text-[10px] text-blue-200/70">Win Rate</p>
                <p className="mt-0.5 text-sm font-extrabold text-emerald-400 tabular-nums">{winRate}%</p>
              </div>
              <div className="rounded-lg bg-[#252c64] p-2.5">
                <p className="text-[10px] text-blue-200/70">Total Wagered</p>
                <p className="mt-0.5 text-xs font-extrabold text-white tabular-nums">
                  {formatRupees(stats?.total_wagered || 0)}
                </p>
              </div>
              <div className="rounded-lg bg-[#252c64] p-2.5">
                <p className="text-[10px] text-blue-200/70">Biggest Win</p>
                <p className="mt-0.5 text-xs font-extrabold text-amber-300 tabular-nums">
                  {formatRupees(stats?.biggest_win || 0)}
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
                <RiVolumeUpFill className="h-4 w-4 text-emerald-400" />
              ) : (
                <RiVolumeMuteFill className="h-4 w-4 text-blue-200/60" />
              )}
              Sound &amp; Alerts
            </span>
            <span className={`text-xs font-bold ${soundEnabled ? 'text-emerald-400' : 'text-blue-200/60'}`}>
              {soundEnabled ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenHowToPlay}
            className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-white hover:bg-white/[0.03]"
          >
            <span className="flex items-center gap-3">
              <RiBookOpenFill className="h-4 w-4 text-blue-300" />
              Notification &amp; Rules
            </span>
            <RiArrowRightSLine className="h-4 w-4 text-blue-200/70" />
          </button>

          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
          >
            <span className="flex items-center gap-3">
              <RiLogoutBoxRLine className="h-4 w-4" />
              Log out
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
