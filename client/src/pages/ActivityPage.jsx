import React, { useCallback, useEffect, useState } from 'react';
import { FcVip, FcCalendar, FcTodoList } from 'react-icons/fc';
import {
  RiVipCrownFill,
  RiGiftFill,
  RiCheckboxCircleFill,
  RiLock2Fill,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiFlashlightFill,
  RiCalendarCheckFill,
  RiRefund2Fill,
  RiShieldStarFill,
  RiHistoryLine,
  RiTrophyFill,
  RiCalculatorFill,
  RiSparklingFill,
  RiArrowRightLine,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const TIER_STYLES = {
  0: { accent: 'text-slate-300', bar: 'bg-slate-400', pill: 'bg-slate-500/20 text-slate-200', overlay: 'from-black/95 via-slate-950/75 to-slate-900/50', img: '/images/hero-arena.jpg' },
  1: { accent: 'text-amber-400', bar: 'bg-amber-500', pill: 'bg-amber-500/20 text-amber-300', overlay: 'from-black/95 via-amber-950/65 to-black/35', img: '/images/vip-banner.jpg' },
  2: { accent: 'text-slate-200', bar: 'bg-slate-300', pill: 'bg-slate-300/20 text-slate-100', overlay: 'from-black/95 via-slate-900/70 to-black/30', img: '/images/room-1m.jpg' },
  3: { accent: 'text-yellow-300', bar: 'bg-yellow-400', pill: 'bg-yellow-400/20 text-yellow-200', overlay: 'from-black/95 via-yellow-950/60 to-black/30', img: '/images/vip-banner.jpg' },
  4: { accent: 'text-emerald-300', bar: 'bg-emerald-400', pill: 'bg-emerald-500/20 text-emerald-200', overlay: 'from-black/95 via-emerald-950/65 to-black/30', img: '/images/room-30s.jpg' },
  5: { accent: 'text-purple-200', bar: 'bg-purple-400', pill: 'bg-purple-500/25 text-purple-200', overlay: 'from-black/95 via-purple-950/70 to-black/30', img: '/images/room-5m.jpg' },
};

const DEFAULT_TIERS = [
  { level: 0, name: 'Explorer', badge: 'VIP 0', wagerPaise: 0, levelUpPaise: 0, monthlyPaise: 0, rebateRate: 0, withdrawLimit: '₹25K/day', payoutSpeed: 'Standard', unlocked: true, levelUpClaimed: false, canClaimLevelUp: false },
  { level: 1, name: 'Bronze', badge: 'VIP 1', wagerPaise: 1500000, levelUpPaise: 5000, monthlyPaise: 2500, rebateRate: 0.001, withdrawLimit: '₹50K/day', payoutSpeed: 'Fast', unlocked: false, levelUpClaimed: false, canClaimLevelUp: false },
  { level: 2, name: 'Silver', badge: 'VIP 2', wagerPaise: 7500000, levelUpPaise: 15000, monthlyPaise: 8000, rebateRate: 0.002, withdrawLimit: '₹1L/day', payoutSpeed: 'Priority', unlocked: false, levelUpClaimed: false, canClaimLevelUp: false },
  { level: 3, name: 'Gold', badge: 'VIP 3', wagerPaise: 25000000, levelUpPaise: 40000, monthlyPaise: 20000, rebateRate: 0.0035, withdrawLimit: '₹2L/day', payoutSpeed: 'Express', unlocked: false, levelUpClaimed: false, canClaimLevelUp: false },
  { level: 4, name: 'Platinum', badge: 'VIP 4', wagerPaise: 100000000, levelUpPaise: 100000, monthlyPaise: 50000, rebateRate: 0.0055, withdrawLimit: '₹5L/day', payoutSpeed: 'VIP Queue', unlocked: false, levelUpClaimed: false, canClaimLevelUp: false },
  { level: 5, name: 'Dubai Diamond', badge: 'VIP 5', wagerPaise: 350000000, levelUpPaise: 300000, monthlyPaise: 150000, rebateRate: 0.01, withdrawLimit: 'Unlimited', payoutSpeed: 'Instant', unlocked: false, levelUpClaimed: false, canClaimLevelUp: false },
];

const DEFAULT_STREAK = [2500, 3500, 5000, 6500, 8000, 10000, 15000];

const METHOD_LABELS = {
  vip_levelup: 'Level-Up Bonus',
  vip_monthly: 'Monthly Salary',
  vip_rebate: 'Instant Rebate',
  checkin: 'Daily Check-In',
};

export default function ActivityPage({ onOpenAuth, onNavigate }) {
  const { user, wallet, setWallet, notify, soundEnabled } = useApp();
  const [vip, setVip] = useState(null);
  const [subTab, setSubTab] = useState('vip'); // 'vip' | 'daily' | 'history'
  const [selectedLevel, setSelectedLevel] = useState(0);
  const [calcDailyWager, setCalcDailyWager] = useState(5000);
  const [busyAction, setBusyAction] = useState('');

  const loadVip = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch('/api/wallet/vip');
      setVip(data.vip);
      setSelectedLevel((prev) => {
        if (prev === 0 && data.vip?.currentTier?.level > 0) return data.vip.currentTier.level;
        return prev;
      });
    } catch {
      // ignore transient
    }
  }, [user]);

  useEffect(() => {
    loadVip();
  }, [loadVip, wallet?.balance]);

  const tiers = vip?.tiers || DEFAULT_TIERS;
  const activeTier = tiers.find((t) => t.level === selectedLevel) || tiers[0];
  const currentTier = vip?.currentTier || tiers[0];
  const totalWagered = vip?.totalWagered || 0;
  const style = TIER_STYLES[activeTier.level] || TIER_STYLES[0];

  const cardProgress =
    activeTier.wagerPaise === 0
      ? 100
      : Math.min(100, Math.max(0, (totalWagered / activeTier.wagerPaise) * 100));
  const remainingPaise = Math.max(0, activeTier.wagerPaise - totalWagered);

  const requireLogin = () => {
    if (!user) {
      onOpenAuth();
      return false;
    }
    return true;
  };

  const handleAction = async (key, endpoint, body, successMsg) => {
    if (!requireLogin()) return;
    setBusyAction(key);
    try {
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      if (data.wallet) setWallet(data.wallet);
      if (data.vip) setVip(data.vip);
      playTone('win', soundEnabled);
      notify(successMsg(data.rewardPaise), 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusyAction('');
    }
  };

  const streakRewards = vip?.checkin?.rewardsPaise || DEFAULT_STREAK;
  const streakCount = vip?.checkin?.streakCount || 0;
  const checkedInToday = Boolean(vip?.checkin?.checkedInToday);

  const estDailyCashback = calcDailyWager * activeTier.rebateRate;
  const estMonthlyCashback = estDailyCashback * 30;

  const claimableCount =
    (vip?.tiers?.filter((t) => t.canClaimLevelUp).length || 0) +
    (vip?.monthly?.canClaim ? 1 : 0) +
    (vip?.rebate?.canClaim ? 1 : 0) +
    (user && !checkedInToday ? 1 : 0);

  return (
    <div className="space-y-3.5 pb-2">
      {/* Top Club Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <RiVipCrownFill className="h-5 w-5 text-amber-400" />
            <h1 className="text-base font-black tracking-tight text-white">Dubai VIP Club</h1>
          </div>
          <p className="text-[11px] text-gray-400">
            Unlock instant rebates, monthly salary &amp; up to ₹3,000 level-up bonus
          </p>
        </div>
        {claimableCount > 0 && (
          <span className="shrink-0 rounded-md bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-300">
            {claimableCount} Ready
          </span>
        )}
      </div>

      {/* Sub-Navigation */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#1b1d22] p-1">
        {[
          { key: 'vip', label: 'VIP Club', icon: FcVip },
          { key: 'daily', label: 'Daily Streak', icon: FcCalendar },
          { key: 'history', label: 'My Rewards', icon: FcTodoList },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                playTone('click', soundEnabled);
                setSubTab(t.key);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                active ? 'bg-[#16a34a] text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: VIP CLUB ==================== */}
      {subTab === 'vip' && (
        <div className="space-y-3.5">
          {/* Tier Selector Pills */}
          <div className="grid grid-cols-6 gap-1">
            {tiers.map((t) => {
              const selected = t.level === selectedLevel;
              const isMine = t.level === currentTier.level;
              return (
                <button
                  key={t.level}
                  type="button"
                  onClick={() => {
                    playTone('click', soundEnabled);
                    setSelectedLevel(t.level);
                  }}
                  className={`relative rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                    selected
                      ? 'bg-amber-400 text-gray-950'
                      : t.unlocked
                      ? 'bg-[#1b1d22] text-amber-300 hover:bg-[#24272f]'
                      : 'bg-[#1b1d22] text-gray-500 hover:text-gray-300'
                  }`}
                >
                  V{t.level}
                  {t.canClaimLevelUp && (
                    <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400" />
                  )}
                  {!t.canClaimLevelUp && isMine && !selected && (
                    <span className="absolute bottom-0.5 left-1/2 h-0.5 w-3 -translate-x-1/2 rounded bg-amber-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Interactive Luxury VIP Card */}
          <div className="relative overflow-hidden rounded-xl bg-[#1b1d22]">
            <img
              src={style.img}
              alt={activeTier.name}
              className="h-44 w-full object-cover opacity-75"
            />
            <div className={`absolute inset-0 bg-gradient-to-t ${style.overlay} p-4 flex flex-col justify-between`}>
              {/* Top Row */}
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-black uppercase ${style.pill}`}>
                      <RiVipCrownFill className="h-3 w-3" /> {activeTier.badge}
                    </span>
                    {activeTier.level === currentTier.level && (
                      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        Current Tier
                      </span>
                    )}
                    {!activeTier.unlocked && (
                      <span className="inline-flex items-center gap-1 rounded bg-black/50 px-2 py-0.5 text-[10px] font-bold text-gray-300">
                        <RiLock2Fill className="h-3 w-3" /> Locked
                      </span>
                    )}
                  </div>
                  <h2 className={`mt-1.5 text-2xl font-black tracking-tight ${style.accent}`}>
                    {activeTier.name}
                  </h2>
                </div>

                {/* Prev / Next Arrows */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={selectedLevel <= 0}
                    onClick={() => setSelectedLevel((l) => Math.max(0, l - 1))}
                    className="rounded-lg bg-black/45 p-1.5 text-white hover:bg-black/70 disabled:opacity-30"
                  >
                    <RiArrowLeftSLine className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedLevel >= 5}
                    onClick={() => setSelectedLevel((l) => Math.min(5, l + 1))}
                    className="rounded-lg bg-black/45 p-1.5 text-white hover:bg-black/70 disabled:opacity-30"
                  >
                    <RiArrowRightSLine className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Bottom Progress */}
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-semibold text-gray-200 tabular-nums">
                    EXP: {formatRupees(totalWagered)} / {formatRupees(activeTier.wagerPaise)}
                  </span>
                  <span className={`font-bold tabular-nums ${style.accent}`}>
                    {cardProgress.toFixed(0)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full transition-all duration-300 ${style.bar}`}
                    style={{ width: `${Math.max(activeTier.unlocked ? 100 : 3, cardProgress)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-gray-300">
                    {activeTier.unlocked
                      ? 'Tier unlocked — enjoy all member perks!'
                      : `Wager ${formatRupees(remainingPaise)} more to unlock`}
                  </span>
                  {!activeTier.unlocked && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('game')}
                      className="inline-flex items-center gap-0.5 font-bold text-emerald-400 hover:underline"
                    >
                      Play WinGo <RiArrowRightLine className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3-Column Personal VIP Snapshot */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#1b1d22] p-3 text-center">
              <p className="text-[10px] text-gray-400">My Rebate</p>
              <p className="mt-0.5 text-base font-black text-emerald-400 tabular-nums">
                {(currentTier.rebateRate * 100).toFixed(2)}%
              </p>
            </div>
            <div className="rounded-xl bg-[#1b1d22] p-3 text-center">
              <p className="text-[10px] text-gray-400">VIP Earned</p>
              <p className="mt-0.5 text-base font-black text-amber-300 tabular-nums">
                {formatRupees(vip?.totalVipRewardsPaise || 0)}
              </p>
            </div>
            <div className="rounded-xl bg-[#1b1d22] p-3 text-center">
              <p className="text-[10px] text-gray-400">Withdraw Cap</p>
              <p className="mt-0.5 text-xs font-extrabold text-white mt-1.5">
                {currentTier.withdrawLimit}
              </p>
            </div>
          </div>

          {/* Instant Claimable Rewards Hub */}
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-gray-300 px-0.5">
              <RiSparklingFill className="h-4 w-4 text-amber-400" />
              <span>Claim Your Rewards</span>
            </h3>

            {/* Selected Tier Level-Up Bonus */}
            <div className="flex items-center justify-between rounded-xl bg-[#1b1d22] p-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                  <RiTrophyFill className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">{activeTier.badge} Level-Up Bonus</p>
                  <p className="text-[11px] text-gray-400">
                    One-time cash gift:{' '}
                    <span className="font-bold text-amber-300 tabular-nums">
                      {formatRupees(activeTier.levelUpPaise)}
                    </span>
                  </p>
                </div>
              </div>
              {activeTier.levelUpPaise === 0 ? (
                <span className="rounded-lg bg-[#262930] px-3 py-1.5 text-[11px] font-bold text-gray-400">
                  Starter
                </span>
              ) : activeTier.levelUpClaimed ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-400">
                  <RiCheckboxCircleFill className="h-3.5 w-3.5" /> Claimed
                </span>
              ) : activeTier.canClaimLevelUp ? (
                <button
                  type="button"
                  disabled={busyAction === `lvl-${activeTier.level}`}
                  onClick={() =>
                    handleAction(
                      `lvl-${activeTier.level}`,
                      '/api/wallet/vip/claim-levelup',
                      { level: activeTier.level },
                      (amt) => `Unlocked ${activeTier.badge} bonus: +${formatRupees(amt)}!`
                    )
                  }
                  className="rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-black text-gray-950 hover:bg-amber-300 transition"
                >
                  {busyAction === `lvl-${activeTier.level}` ? '...' : 'Claim'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#262930] px-3 py-1.5 text-[11px] font-bold text-gray-400">
                  <RiLock2Fill className="h-3 w-3" /> Locked
                </span>
              )}
            </div>

            {/* Monthly VIP Salary */}
            <div className="flex items-center justify-between rounded-xl bg-[#1b1d22] p-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300">
                  <RiGiftFill className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Monthly VIP Salary</p>
                  <p className="text-[11px] text-gray-400">
                    Your {currentTier.badge} pay:{' '}
                    <span className="font-bold text-purple-300 tabular-nums">
                      {formatRupees(currentTier.monthlyPaise)}/mo
                    </span>
                    {currentTier.monthlyPaise > 0 && !vip?.monthly?.claimedThisMonth && (vip?.monthly?.monthlyWageredPaise || 0) < (vip?.monthly?.minWagerPaise || 250000) && (
                      <span className="block text-[10px] text-amber-300 tabular-nums">
                        This month: {formatRupees(vip?.monthly?.monthlyWageredPaise || 0)} / {formatRupees(vip?.monthly?.minWagerPaise || 250000)} required
                      </span>
                    )}
                  </p>
                </div>
              </div>
              {vip?.monthly?.claimedThisMonth ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-400">
                  <RiCheckboxCircleFill className="h-3.5 w-3.5" /> Paid
                </span>
              ) : vip?.monthly?.canClaim ? (
                <button
                  type="button"
                  disabled={busyAction === 'monthly'}
                  onClick={() =>
                    handleAction(
                      'monthly',
                      '/api/wallet/vip/claim-monthly',
                      null,
                      (amt) => `Monthly VIP salary credited: +${formatRupees(amt)}!`
                    )
                  }
                  className="rounded-lg bg-purple-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-500 transition"
                >
                  {busyAction === 'monthly' ? '...' : 'Claim'}
                </button>
              ) : currentTier.level === 0 ? (
                <span className="rounded-lg bg-[#262930] px-3 py-1.5 text-[11px] font-bold text-gray-400">
                  VIP 1+
                </span>
              ) : (
                <span className="rounded-lg bg-[#262930] px-3 py-1.5 text-[11px] font-bold text-amber-300">
                  Need ₹2.5K/mo
                </span>
              )}
            </div>

            {/* Instant Betting Rebate */}
            <div className="flex items-center justify-between rounded-xl bg-[#1b1d22] p-3.5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <RiRefund2Fill className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Instant Betting Rebate</p>
                  <p className="text-[11px] text-gray-400 tabular-nums">
                    {currentTier.rebateRate <= 0 ? (
                      'Reach VIP 1 (₹15,000 wagered) to unlock cashback'
                    ) : (
                      <>
                        Today wagered: {formatRupees(vip?.rebate?.todayWageredPaise || 0)} • Ready:{' '}
                        <span className="font-bold text-emerald-400">
                          {formatRupees(vip?.rebate?.availablePaise || 0)}
                        </span>{' '}
                        <span className="text-[10px] text-gray-500">(Min ₹10)</span>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyAction === 'rebate' || (user && !vip?.rebate?.canClaim)}
                onClick={() =>
                  handleAction(
                    'rebate',
                    '/api/wallet/vip/claim-rebate',
                    null,
                    (amt) => `Rebate cashback claimed: +${formatRupees(amt)}!`
                  )
                }
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  !user || vip?.rebate?.canClaim
                    ? 'bg-[#16a34a] text-white hover:bg-[#15803d]'
                    : 'bg-[#262930] text-gray-500 cursor-not-allowed'
                }`}
              >
                {busyAction === 'rebate' ? '...' : 'Claim'}
              </button>
            </div>
          </div>

          {/* Selected Tier Perks Breakdown */}
          <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#262930]">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                <RiShieldStarFill className="h-4 w-4 text-amber-400" />
                <span>{activeTier.badge} {activeTier.name} Privileges</span>
              </span>
              <span className="text-[10px] font-semibold text-gray-400">Min {formatRupees(activeTier.wagerPaise)}</span>
            </div>
            <div className="divide-y divide-[#262930] text-xs">
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-400">Level-Up Cash Bonus</span>
                <span className="font-bold text-amber-300 tabular-nums">{formatRupees(activeTier.levelUpPaise)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-400">Monthly Salary</span>
                <span className="font-bold text-white tabular-nums">{formatRupees(activeTier.monthlyPaise)}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-400">Daily Betting Rebate</span>
                <span className="font-bold text-emerald-400 tabular-nums">{(activeTier.rebateRate * 100).toFixed(2)}%</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-400">Daily Withdrawal Limit</span>
                <span className="font-bold text-white">{activeTier.withdrawLimit}</span>
              </div>
              <div className="flex justify-between px-4 py-2.5">
                <span className="text-gray-400">Payout Processing</span>
                <span className="font-bold text-emerald-400">{activeTier.payoutSpeed}</span>
              </div>
            </div>
          </div>

          {/* Interactive Cashback Calculator (High-Conversion Feature) */}
          <div className="rounded-xl bg-[#1b1d22] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                <RiCalculatorFill className="h-4 w-4 text-emerald-400" />
                <span>Rebate Earnings Calculator</span>
              </span>
              <span className="text-[10px] font-bold text-amber-300">{activeTier.badge} Rate</span>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-gray-400 mb-1.5">
                <span>If you wager daily:</span>
                <span className="font-bold text-white tabular-nums">₹{calcDailyWager.toLocaleString('en-IN')}</span>
              </div>
              <input
                type="range"
                min={500}
                max={50000}
                step={500}
                value={calcDailyWager}
                onChange={(e) => setCalcDailyWager(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-[#121316] p-2.5 text-center">
                <p className="text-[10px] text-gray-400">Daily Cashback</p>
                <p className="mt-0.5 text-sm font-black text-emerald-400 tabular-nums">
                  ₹{estDailyCashback.toFixed(2)}
                </p>
              </div>
              <div className="rounded-lg bg-[#121316] p-2.5 text-center">
                <p className="text-[10px] text-gray-400">Monthly Passive Bonus</p>
                <p className="mt-0.5 text-sm font-black text-amber-300 tabular-nums">
                  ₹{estMonthlyCashback.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                </p>
              </div>
            </div>
          </div>

          {/* All Tiers Comparison Ladder */}
          <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#262930]">
              <span className="text-xs font-bold text-gray-300">All VIP Tiers</span>
            </div>
            <div className="grid grid-cols-4 bg-[#121316] px-3 py-2 text-[10px] font-bold uppercase text-gray-400">
              <span>Tier</span>
              <span className="text-right">Wager</span>
              <span className="text-right">Bonus</span>
              <span className="text-right">Rebate</span>
            </div>
            <div className="divide-y divide-[#262930] text-xs">
              {tiers.slice(1).map((t) => (
                <button
                  key={t.level}
                  type="button"
                  onClick={() => setSelectedLevel(t.level)}
                  className={`grid w-full grid-cols-4 items-center px-3 py-2.5 text-left transition ${
                    selectedLevel === t.level ? 'bg-amber-500/10' : 'hover:bg-white/[0.02]'
                  }`}
                >
                  <span className="font-bold text-white flex items-center gap-1">
                    {t.badge}
                    {t.unlocked && <RiCheckboxCircleFill className="h-3 w-3 text-emerald-400" />}
                  </span>
                  <span className="text-right text-gray-300 tabular-nums">₹{(t.wagerPaise / 100).toLocaleString('en-IN')}</span>
                  <span className="text-right font-bold text-amber-300 tabular-nums">₹{t.levelUpPaise / 100}</span>
                  <span className="text-right font-bold text-emerald-400 tabular-nums">{(t.rebateRate * 100).toFixed(2)}%</span>
                </button>
              ))}
            </div>
          </div>

          {/* Upgrade CTA */}
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('game')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#15803d] transition"
            >
              <RiFlashlightFill className="h-4 w-4" />
              <span>Play WinGo to Level Up Faster</span>
            </button>
          )}
        </div>
      )}

      {/* ==================== TAB 2: DAILY STREAK ==================== */}
      {subTab === 'daily' && (
        <div className="space-y-3.5">
          <div className="relative overflow-hidden rounded-xl bg-[#1b1d22] p-4">
            <img
              src="/images/vip-banner.jpg"
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="relative z-10">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-black text-white">7-Day Check-In Streak</h2>
                  <p className="text-xs text-gray-300">Check in daily to reach the ₹150.00 Day 7 jackpot!</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-gray-400">Streak</p>
                  <p className="text-lg font-black text-amber-300 tabular-nums">{streakCount}/7</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-4 gap-2">
                {streakRewards.slice(0, 6).map((amt, i) => {
                  const dayNum = i + 1;
                  const done = dayNum <= streakCount;
                  const isNext = !checkedInToday && dayNum === Math.min(7, streakCount + 1);
                  return (
                    <div
                      key={dayNum}
                      className={`rounded-lg p-2.5 text-center ${
                        done
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : isNext
                          ? 'bg-amber-400/20 ring-1 ring-amber-400 text-amber-200'
                          : 'bg-black/45 text-gray-300'
                      }`}
                    >
                      <p className="text-[10px] font-bold">Day {dayNum}</p>
                      <p className="mt-1 text-xs font-black tabular-nums">₹{amt / 100}</p>
                      {done && <RiCheckboxCircleFill className="mx-auto mt-1 h-3.5 w-3.5 text-emerald-400" />}
                    </div>
                  );
                })}
                {/* Day 7 Big Card */}
                <div
                  className={`col-span-2 flex items-center justify-between rounded-lg px-3 py-2.5 ${
                    streakCount >= 7
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-amber-500/20 ring-1 ring-amber-400/60 text-amber-200'
                  }`}
                >
                  <div>
                    <p className="text-[10px] font-bold uppercase">Day 7 Jackpot</p>
                    <p className="text-base font-black tabular-nums">₹{streakRewards[6] / 100}</p>
                  </div>
                  <RiTrophyFill className="h-6 w-6 text-amber-300" />
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction === 'checkin' || (user && checkedInToday)}
                onClick={() =>
                  handleAction(
                    'checkin',
                    '/api/wallet/checkin',
                    null,
                    (amt) => `Daily check-in claimed: +${formatRupees(amt)}!`
                  )
                }
                className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg py-3 text-xs font-black uppercase transition ${
                  user && checkedInToday
                    ? 'bg-[#262930] text-gray-400 cursor-not-allowed'
                    : 'bg-[#16a34a] text-white hover:bg-[#15803d]'
                }`}
              >
                {user && checkedInToday ? (
                  <>
                    <RiCheckboxCircleFill className="h-4 w-4 text-emerald-400" /> Checked In Today
                  </>
                ) : busyAction === 'checkin' ? (
                  'Claiming...'
                ) : (
                  <>
                    <RiGiftFill className="h-4 w-4" />
                    Claim Day {vip?.checkin?.nextStreakDay || 1} (+{formatRupees(vip?.checkin?.nextRewardPaise || 2500)})
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Bonus Opportunities */}
          <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#262930]">
              <span className="text-xs font-bold text-gray-300">Active Promotions</span>
            </div>
            <div className="divide-y divide-[#262930] text-xs">
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-bold text-white">Exact Number Multiplier</p>
                  <p className="text-[11px] text-gray-400">Hit exact 0–9 digit in any WinGo room</p>
                </div>
                <span className="font-black text-emerald-400">8.82x</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-bold text-white">Violet Special Draw</p>
                  <p className="text-[11px] text-gray-400">Lands on 0 or 5 for boosted payout</p>
                </div>
                <span className="font-black text-purple-400">4.41x</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="font-bold text-white">New Account Bonus</p>
                  <p className="text-[11px] text-gray-400">₹10 welcome credit (playable on ₹999 deposit)</p>
                </div>
                <span className="font-black text-amber-300">₹10</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: REWARD HISTORY ==================== */}
      {subTab === 'history' && (
        <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#262930]">
            <span className="text-xs font-bold text-gray-300">VIP Reward Payouts</span>
            <span className="text-[11px] font-bold text-amber-300 tabular-nums">
              Total: {formatRupees(vip?.totalVipRewardsPaise || 0)}
            </span>
          </div>

          {!user ? (
            <div className="p-6 text-center space-y-2.5">
              <p className="text-xs text-gray-400">Sign in to view your VIP reward claims.</p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-[#16a34a] px-4 py-2 text-xs font-bold text-white"
              >
                Sign In
              </button>
            </div>
          ) : (vip?.vipHistory || []).length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">
              No VIP rewards claimed yet. Claim your daily check-in or level up!
            </p>
          ) : (
            <div className="divide-y divide-[#262930]">
              {vip.vipHistory.map((item) => (
                <div key={item.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <p className="text-xs font-bold text-white">{METHOD_LABELS[item.method] || item.method}</p>
                    <p className="text-[11px] text-gray-400">{item.note}</p>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                    +{formatRupees(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
