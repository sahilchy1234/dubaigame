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
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';

export default function ProfilePage({ onOpenAuth, onOpenHowToPlay, onOpenDeposit, onOpenWithdraw, onOpenAdmin, onOpenReferral }) {
  const { user, wallet, logout, soundEnabled, setSoundEnabled } = useApp();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/wallet/stats')
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="rounded-xl bg-[#1b1d22] p-8 text-center space-y-3">
        <img
          src="/images/avatar.jpg"
          alt="Player"
          className="mx-auto h-16 w-16 rounded-full object-cover"
        />
        <p className="text-base font-bold text-white">Welcome to Dubai.Game</p>
        <p className="text-xs text-gray-400">Sign in to view your stats and manage your wallet.</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-lg bg-[#16a34a] px-6 py-2.5 text-xs font-bold text-white"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const totalBets = stats?.total_bets || 0;
  const wonBets = stats?.won_bets || 0;
  const winRate = totalBets > 0 ? ((wonBets / totalBets) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      {/* Clean User Header */}
      <div className="flex items-center gap-3.5 rounded-xl bg-[#1b1d22] p-4">
        <img
          src="/images/avatar.jpg"
          alt={user.username}
          className="h-14 w-14 rounded-full object-cover"
        />
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-white">{user.username}</h2>
            {user.role === 'admin' && (
              <span className="inline-flex items-center gap-1 rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                <RiShieldCheckFill className="h-3 w-3" /> Admin
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400">{user.contact}</p>
          <p className="mt-0.5 text-[11px] font-mono text-gray-500">ID: {String(user.id).padStart(6, '0')}</p>
        </div>
      </div>

      {/* Account Wallet & Quick Deposit / Withdraw */}
      <div className="rounded-xl bg-[#1b1d22] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs text-gray-400">
            <RiWallet3Fill className="h-4 w-4 text-emerald-400" />
            <span>Wallet Balance</span>
          </span>
          <span className="text-lg font-black text-white tabular-nums">
            {formatRupees(wallet?.balance || 0)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onOpenWithdraw}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#e11d48] py-2.5 text-xs font-bold text-white hover:bg-[#be123c] active:scale-[0.98] transition"
          >
            <RiArrowUpCircleFill className="h-4 w-4" />
            <span>Withdraw</span>
          </button>
          <button
            type="button"
            onClick={onOpenDeposit}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#16a34a] py-2.5 text-xs font-bold text-white hover:bg-[#15803d] active:scale-[0.98] transition"
          >
            <RiArrowDownCircleFill className="h-4 w-4" />
            <span>Deposit</span>
          </button>
        </div>
      </div>

      {/* Clean 2x2 Stats */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-[#1b1d22] p-3.5">
          <p className="text-xs text-gray-400">Total Bets</p>
          <p className="mt-1 text-lg font-extrabold text-white tabular-nums">{totalBets}</p>
        </div>
        <div className="rounded-xl bg-[#1b1d22] p-3.5">
          <p className="text-xs text-gray-400">Win Rate</p>
          <p className="mt-1 text-lg font-extrabold text-emerald-400 tabular-nums">{winRate}%</p>
        </div>
        <div className="rounded-xl bg-[#1b1d22] p-3.5">
          <p className="text-xs text-gray-400">Total Wagered</p>
          <p className="mt-1 text-base font-extrabold text-white tabular-nums">
            {formatRupees(stats?.total_wagered || 0)}
          </p>
        </div>
        <div className="rounded-xl bg-[#1b1d22] p-3.5">
          <p className="text-xs text-gray-400">Biggest Win</p>
          <p className="mt-1 text-base font-extrabold text-amber-400 tabular-nums">
            {formatRupees(stats?.biggest_win || 0)}
          </p>
        </div>
      </div>

      {/* Clean Settings List */}
      <div className="rounded-xl bg-[#1b1d22] divide-y divide-[#262930]">
        {onOpenReferral && (
          <button
            type="button"
            onClick={onOpenReferral}
            className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-bold text-emerald-400"
          >
            <span className="flex items-center gap-3">
              <RiTeamFill className="h-4 w-4" />
              Refer &amp; Earn (₹50 + 1% Commission)
            </span>
            <RiArrowRightSLine className="h-4 w-4" />
          </button>
        )}
        {user.role === 'admin' && onOpenAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-bold text-purple-300"
          >
            <span className="flex items-center gap-3">
              <RiShieldCheckFill className="h-4 w-4 text-purple-400" />
              Open Admin Control Panel
            </span>
            <RiArrowRightSLine className="h-4 w-4 text-purple-400" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setSoundEnabled((s) => !s)}
          className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-gray-200"
        >
          <span className="flex items-center gap-3">
            {soundEnabled ? <RiVolumeUpFill className="h-4 w-4 text-emerald-400" /> : <RiVolumeMuteFill className="h-4 w-4 text-gray-400" />}
            Sound Effects
          </span>
          <span className={`text-xs font-bold ${soundEnabled ? 'text-emerald-400' : 'text-gray-500'}`}>
            {soundEnabled ? 'On' : 'Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenHowToPlay}
          className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-semibold text-gray-200"
        >
          <span className="flex items-center gap-3">
            <RiBookOpenFill className="h-4 w-4 text-blue-400" />
            Game Rules &amp; Payouts
          </span>
          <RiArrowRightSLine className="h-4 w-4 text-gray-500" />
        </button>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-between px-4 py-3.5 text-xs font-bold text-red-400"
        >
          <span className="flex items-center gap-3">
            <RiLogoutBoxRLine className="h-4 w-4" />
            Sign Out
          </span>
        </button>
      </div>
    </div>
  );
}
