import React, { useCallback, useEffect, useState } from 'react';
import {
  RiShieldCheckFill,
  RiShuffleLine,
  RiRefreshLine,
  RiCheckboxCircleFill,
  RiCloseCircleFill,
  RiTimeFill,
  RiUser3Fill,
  RiBarChartBoxFill,
  RiCoinsFill,
  RiArrowLeftLine,
  RiLogoutBoxRLine,
  RiHistoryLine,
  RiCloseLine,
  RiFileCopyLine,
  RiCheckLine,
  RiExternalLinkLine,
} from '@remixicon/react';
import NumberBall from '../components/NumberBall';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const ROOM_KEYS = ['30s', '1m', '3m', '5m'];

export default function AdminPage({ onOpenAuth, onBackToGame }) {
  const { user, logout, rooms, notify, refreshWallet, soundEnabled, lastSettled } = useApp();
  const [adminRoom, setAdminRoom] = useState('30s');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [txFilter, setTxFilter] = useState('pending'); // 'all' | 'pending' | 'deposit' | 'withdraw' | 'completed' | 'rejected'
  const [adjustUser, setAdjustUser] = useState('');
  const [adjustAction, setAdjustAction] = useState('credit');
  const [adjustAmount, setAdjustAmount] = useState(500);
  const [adjustNote, setAdjustNote] = useState('');
  const [wagerUser, setWagerUser] = useState('');
  const [wagerAmount, setWagerAmount] = useState(500);
  const [userSearch, setUserSearch] = useState('');
  const [betHistoryUser, setBetHistoryUser] = useState(null);
  const [betHistoryRoom, setBetHistoryRoom] = useState('all');
  const [betHistoryStatus, setBetHistoryStatus] = useState('all');
  const [betHistoryPage, setBetHistoryPage] = useState(1);
  const [betHistoryData, setBetHistoryData] = useState(null);
  const [betHistoryLoading, setBetHistoryLoading] = useState(false);
  const [grantSpinUser, setGrantSpinUser] = useState('');
  const [grantSpinsCount, setGrantSpinsCount] = useState(1);
  const [copiedTxId, setCopiedTxId] = useState(null);
  const betHistoryRef = React.useRef(null);
  const wagerFormRef = React.useRef(null);
  const reqSeqRef = React.useRef(0);

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    const seq = ++reqSeqRef.current;
    try {
      const res = await apiFetch(`/api/admin/overview?room=${adminRoom}`);
      if (seq === reqSeqRef.current) {
        setData(res);
      }
    } catch {
      // ignore transient
    }
  }, [user, adminRoom]);

  useEffect(() => {
    loadOverview();
    const id = setInterval(loadOverview, 1500);
    return () => clearInterval(id);
  }, [loadOverview]);

  useEffect(() => {
    if (lastSettled) {
      loadOverview();
    }
  }, [lastSettled, loadOverview]);

  const loadUserBetHistory = useCallback(async (userObj, roomFilter, statusFilter, pageNum) => {
    if (!userObj?.id || !user || user.role !== 'admin') return;
    setBetHistoryLoading(true);
    try {
      const qs = new URLSearchParams({
        room: roomFilter,
        status: statusFilter,
        page: String(pageNum),
        limit: '20',
      });
      const res = await apiFetch(`/api/admin/users/${userObj.id}/bets?${qs.toString()}`);
      setBetHistoryData(res);
    } catch (err) {
      notify(err.message || 'Failed to load user bet history', 'error');
    } finally {
      setBetHistoryLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    if (betHistoryUser) {
      loadUserBetHistory(betHistoryUser, betHistoryRoom, betHistoryStatus, betHistoryPage);
    }
  }, [betHistoryUser, betHistoryRoom, betHistoryStatus, betHistoryPage, lastSettled, loadUserBetHistory]);

  const handleInspectUserBets = (u) => {
    playTone('click', soundEnabled);
    setBetHistoryUser(u);
    setBetHistoryPage(1);
    setTimeout(() => {
      betHistoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const handleMiniGameSetting = async (payload) => {
    setBusy(true);
    try {
      await apiFetch('/api/admin/minigames/settings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      playTone('click', soundEnabled);
      notify('Mini-games settings updated', 'success');
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantSpin = async (e) => {
    e.preventDefault();
    const target = grantSpinUser || data?.users?.[0]?.username;
    if (!target) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/minigames/grant-spin', {
        method: 'POST',
        body: JSON.stringify({ username: target, spins: Number(grantSpinsCount) }),
      });
      playTone('click', soundEnabled);
      notify(`Granted ${grantSpinsCount} bonus spin(s) to @${target}`, 'success');
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetRouletteSlot = async (slot, randomize = false) => {
    setBusy(true);
    try {
      await apiFetch('/api/admin/roulette/next-slot', {
        method: 'POST',
        body: JSON.stringify({ slot, randomize }),
      });
      playTone('click', soundEnabled);
      notify(randomize ? 'Randomized Mini Roulette next slot' : `Mini Roulette next slot set to #${slot}`, 'success');
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSetResult = async (num, randomize = false) => {
    setBusy(true);
    try {
      await apiFetch('/api/admin/next-result', {
        method: 'POST',
        body: JSON.stringify({ room: adminRoom, number: num, randomize }),
      });
      playTone('click', soundEnabled);
      notify(
        randomize ? `Randomized ${adminRoom} next result` : `Next ${adminRoom} result set to #${num}`,
        'success'
      );
      await loadOverview();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTxAction = async (id, action) => {
    try {
      await apiFetch(`/api/admin/transactions/${id}/${action}`, { method: 'POST' });
      notify(`Transaction ${action}d`, 'success');
      loadOverview();
      refreshWallet();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleWalletAdjust = async (e) => {
    e.preventDefault();
    const targetUser = adjustUser || data?.users?.[0]?.username;
    if (!targetUser) return;
    setBusy(true);
    try {
      await apiFetch('/api/admin/wallet-adjust', {
        method: 'POST',
        body: JSON.stringify({
          username: targetUser,
          action: adjustAction,
          amountInRupees: Number(adjustAmount),
          note: adjustNote,
        }),
      });
      playTone('click', soundEnabled);
      notify(
        `${adjustAction === 'credit' ? 'Credited' : 'Debited'} ₹${Number(adjustAmount)} for @${targetUser}`,
        'success'
      );
      setAdjustNote('');
      await loadOverview();
      refreshWallet();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleWagerAdjust = async (action = 'add') => {
    const targetUser = wagerUser || data?.users?.[0]?.username;
    if (!targetUser) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/admin/wager-adjust', {
        method: 'POST',
        body: JSON.stringify({
          username: targetUser,
          action,
          amountInRupees: Number(wagerAmount),
        }),
      });
      playTone('click', soundEnabled);
      if (action === 'add') {
        notify(
          `Added ₹${Number(wagerAmount).toLocaleString('en-IN')} wager requirement to @${targetUser} (Remaining: ${formatRupees(res.wallet?.remaining_wager || 0)})`,
          'success'
        );
      } else {
        notify(`Cleared withdrawal wager requirement for @${targetUser}`, 'success');
      }
      await loadOverview();
      await refreshWallet();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const liveTick = rooms[adminRoom] || data?.snapshot || { remaining: 0, periodId: '---', status: 'open' };
  const mins = String(Math.floor((liveTick.remaining || 0) / 60)).padStart(2, '0');
  const secs = String((liveTick.remaining || 0) % 60).padStart(2, '0');
  const nextRes = data?.nextResult;
  const exposure = data?.exposure;
  const stats = data?.platformStats;
  const allDwTxs = data?.pendingTransactions || [];
  const pendingCount = allDwTxs.filter((t) => t.status === 'pending').length;
  const filteredDwTxs = allDwTxs.filter((t) => {
    if (txFilter === 'all') return true;
    if (txFilter === 'pending' || txFilter === 'completed' || txFilter === 'rejected') {
      return t.status === txFilter;
    }
    return t.type === txFilter;
  });
  const usersList = data?.users || [];

  return (
    <div className="min-h-screen bg-[#0c0d10] text-white">
      {/* Dedicated Standalone Admin Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#262930] bg-[#16181d]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToGame}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#262930] px-3 py-1.5 text-xs font-bold text-gray-200 hover:text-white"
            >
              <RiArrowLeftLine className="h-4 w-4" />
              <span>Back to Game</span>
            </button>
            <div className="flex items-center gap-2">
              <RiShieldCheckFill className="h-5 w-5 text-purple-400" />
              <span className="text-sm font-black tracking-wide">
                Dubai<span className="text-emerald-400">.Game</span>{' '}
                <span className="text-purple-400 font-bold">Admin</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user?.role === 'admin' && (
              <>
                <button
                  type="button"
                  onClick={loadOverview}
                  className="rounded-lg bg-[#262930] p-2 text-gray-300 hover:text-white"
                  title="Refresh"
                >
                  <RiRefreshLine className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-500/15 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/25"
                >
                  <RiLogoutBoxRLine className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 space-y-4">
        {!user || user.role !== 'admin' ? (
          <div className="mx-auto mt-12 max-w-md rounded-xl bg-[#1b1d22] p-8 text-center space-y-3">
            <RiShieldCheckFill className="mx-auto h-12 w-12 text-purple-400" />
            <h1 className="text-lg font-extrabold text-white">Dubai.Game Admin Panel</h1>
            <p className="text-xs text-gray-400">
              Sign in with an Admin account to view live round results, bet exposure, and approvals.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg bg-purple-600 px-6 py-2.5 text-xs font-bold text-white hover:bg-purple-500"
            >
              Sign In as Admin
            </button>
          </div>
        ) : (
          <>
            {/* Platform KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#1b1d22] p-4">
                <p className="flex items-center gap-1.5 text-xs text-gray-400">
                  <RiCoinsFill className="h-4 w-4 text-emerald-400" /> House Net Profit
                </p>
                <p
                  className={`mt-1.5 text-xl font-black tabular-nums ${
                    (stats?.houseProfit || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatRupees(stats?.houseProfit || 0)}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500 tabular-nums">
                  Total Wagered: {formatRupees(stats?.totalWagered || 0)}
                </p>
              </div>

              <div className="rounded-xl bg-[#1b1d22] p-4">
                <p className="flex items-center gap-1.5 text-xs text-gray-400">
                  <RiBarChartBoxFill className="h-4 w-4 text-amber-400" /> Active Bets (All Rooms)
                </p>
                <p className="mt-1.5 text-xl font-black text-white tabular-nums">
                  {stats?.activeBetsCount || 0} bets
                </p>
                <p className="mt-0.5 text-[11px] text-amber-300 tabular-nums">
                  Staked: {formatRupees(stats?.activeBetsStaked || 0)}
                </p>
              </div>

              <div className="rounded-xl bg-[#1b1d22] p-4">
                <p className="flex items-center gap-1.5 text-xs text-gray-400">
                  <RiUser3Fill className="h-4 w-4 text-blue-400" /> Players &amp; Deposits
                </p>
                <p className="mt-1.5 text-xl font-black text-white tabular-nums">
                  {stats?.totalUsers || 0} users
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500 tabular-nums">
                  Deposited: {formatRupees(stats?.totalDeposited || 0)}
                </p>
              </div>

              <div className="rounded-xl bg-[#1b1d22] p-4">
                <p className="flex items-center gap-1.5 text-xs text-gray-400">
                  <RiTimeFill className="h-4 w-4 text-purple-400" /> Pending Approvals
                </p>
                <p className="mt-1.5 text-xl font-black text-amber-300 tabular-nums">
                  {stats?.pendingRequests || 0} requests
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500 tabular-nums">
                  Withdrawn: {formatRupees(stats?.totalWithdrawn || 0)}
                </p>
              </div>
            </div>

            {/* All 4 Live Rooms Overview Switcher */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              {ROOM_KEYS.map((rk) => {
                const rState = rooms[rk] || { remaining: 0, status: 'open', periodId: '---' };
                const rMin = String(Math.floor((rState.remaining || 0) / 60)).padStart(2, '0');
                const rSec = String((rState.remaining || 0) % 60).padStart(2, '0');
                const active = adminRoom === rk;
                return (
                  <button
                    key={rk}
                    type="button"
                    onClick={() => setAdminRoom(rk)}
                    className={`rounded-xl p-3 text-left transition ${
                      active
                        ? 'bg-purple-600 text-white'
                        : 'bg-[#1b1d22] text-gray-300 hover:bg-[#24272f]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase">WinGo {rk}</span>
                      <span className="font-mono text-xs font-black tabular-nums">
                        {rMin}:{rSec}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] opacity-75 tabular-nums">{rState.periodId}</p>
                  </button>
                );
              })}
            </div>

            {/* Main 2-Column Admin Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Column: Next Result Control & Exposure */}
              <div className="lg:col-span-5 space-y-4">
                <div className="rounded-xl bg-[#1b1d22] p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-gray-400">
                        Active Round • WinGo {adminRoom}
                      </p>
                      <p className="font-mono text-xs font-bold text-white tabular-nums">{liveTick.periodId}</p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          liveTick.status === 'locked'
                            ? 'bg-red-500/20 text-red-400'
                            : 'bg-emerald-500/20 text-emerald-400'
                        }`}
                      >
                        {liveTick.status}
                      </span>
                      <p className="mt-0.5 font-mono text-lg font-black text-white tabular-nums">
                        {mins}:{secs}
                      </p>
                    </div>
                  </div>

                  {nextRes && (
                    <div className="flex items-center justify-between rounded-xl bg-[#121316] p-3.5">
                      <div className="flex items-center gap-3">
                        <NumberBall num={nextRes.number} size="lg" />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold text-white">Next Result: #{nextRes.number}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                nextRes.isOverridden ? 'bg-purple-500/25 text-purple-300' : 'bg-white/10 text-gray-300'
                              }`}
                            >
                              {nextRes.isOverridden ? 'Manual' : 'Auto'}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                nextRes.color?.includes('green')
                                  ? 'bg-emerald-500/20 text-emerald-400'
                                  : 'bg-red-500/20 text-red-400'
                              }`}
                            >
                              {nextRes.color?.replace('_', ' + ')}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                nextRes.size === 'big'
                                  ? 'bg-orange-500/20 text-orange-400'
                                  : 'bg-blue-500/20 text-blue-400'
                              }`}
                            >
                              {nextRes.size}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetResult(null, true)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#262930] px-3 py-2 text-xs font-bold text-gray-200 hover:text-white"
                      >
                        <RiShuffleLine className="h-3.5 w-3.5" /> Randomize
                      </button>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold text-gray-400 mb-2">Override Next Winning Number (0–9)</p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={busy}
                          onClick={() => handleSetResult(n, false)}
                          className={`rounded-lg py-2 text-xs font-extrabold transition ${
                            nextRes?.number === n
                              ? 'bg-purple-600 text-white'
                              : 'bg-[#121316] text-gray-300 hover:bg-[#262930]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  {exposure && (
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#121316] p-3 text-center">
                      <div>
                        <p className="text-[10px] text-gray-400">Round Staked</p>
                        <p className="text-xs font-extrabold text-white tabular-nums">
                          {formatRupees(exposure.totalStaked)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-400">Est. Payout</p>
                        <p className="text-xs font-extrabold text-amber-300 tabular-nums">
                          {formatRupees(exposure.projectedPayout)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-400">Est. Net</p>
                        <p
                          className={`text-xs font-extrabold tabular-nums ${
                            exposure.projectedNet >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {exposure.projectedNet >= 0 ? '+' : ''}
                          {formatRupees(exposure.projectedNet)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {exposure && (
                  <div className="rounded-xl bg-[#1b1d22] p-4 space-y-3">
                    <h3 className="text-xs font-bold text-gray-300">Round Exposure Breakdown</h3>

                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {[
                        { label: 'Green', val: exposure.colors.green, cls: 'text-emerald-400' },
                        { label: 'Violet', val: exposure.colors.violet, cls: 'text-purple-400' },
                        { label: 'Red', val: exposure.colors.red, cls: 'text-red-400' },
                        { label: 'Big', val: exposure.sizes.big, cls: 'text-orange-400' },
                        { label: 'Small', val: exposure.sizes.small, cls: 'text-blue-400' },
                      ].map((item) => (
                        <div key={item.label} className="rounded-lg bg-[#121316] p-2">
                          <p className={`text-[10px] font-bold ${item.cls}`}>{item.label}</p>
                          <p className="mt-0.5 text-[11px] font-extrabold text-white tabular-nums">
                            ₹{Math.round(item.val / 100)}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 text-center">
                      {exposure.numbers.map((amt, idx) => (
                        <div key={idx} className="flex items-center justify-between rounded-lg bg-[#121316] px-2.5 py-1.5">
                          <span className="text-[11px] font-black text-gray-400">#{idx}</span>
                          <span className="text-[11px] font-bold text-white tabular-nums">₹{Math.round(amt / 100)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Live Bets & Pending Approvals */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#262930]">
                    <span className="text-xs font-bold text-gray-200">
                      Current Round Bets ({data?.roundBets?.length || 0})
                    </span>
                    <span className="text-[11px] text-gray-400">WinGo {adminRoom}</span>
                  </div>

                  {(data?.roundBets || []).length === 0 ? (
                    <p className="py-10 text-center text-xs text-gray-500">
                      No bets placed in this round yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#262930] max-h-96 overflow-y-auto no-scrollbar">
                      {data.roundBets.map((b) => (
                        <div key={b.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                          <div className="flex items-center gap-2.5">
                            <span className="font-bold text-white">@{b.username}</span>
                            <span className="rounded bg-[#262930] px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-400">
                              {b.bet_value}
                            </span>
                            <span className="text-[10px] text-gray-500 uppercase">{b.bet_type}</span>
                          </div>
                          <span className="font-bold text-white tabular-nums">
                            {formatRupees(b.total_amount)} (X{b.multiplier})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Deposit & Withdrawal Control Center */}
                <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#262930]">
                    <span className="text-xs font-bold text-white">
                      Deposit &amp; Withdrawal Control ({pendingCount} pending)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { key: 'pending', label: 'Pending' },
                        { key: 'deposit', label: 'Deposits' },
                        { key: 'withdraw', label: 'Withdrawals' },
                        { key: 'completed', label: 'Approved' },
                        { key: 'rejected', label: 'Rejected' },
                        { key: 'all', label: 'All' },
                      ].map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setTxFilter(f.key)}
                          className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                            txFilter === f.key
                              ? 'bg-purple-600 text-white'
                              : 'bg-[#121316] text-gray-400 hover:text-white'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredDwTxs.length === 0 ? (
                    <p className="py-8 text-center text-xs text-gray-500">No matching deposit or withdrawal requests.</p>
                  ) : (
                    <div className="divide-y divide-[#262930] max-h-80 overflow-y-auto no-scrollbar">
                      {filteredDwTxs.map((t) => (
                        <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  t.type === 'deposit'
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-red-500/20 text-red-400'
                                }`}
                              >
                                {t.type}
                              </span>
                              <span className="text-xs font-bold text-white">@{t.username}</span>
                              <span className="text-[10px] uppercase text-gray-500">{t.method}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  t.status === 'pending'
                                    ? 'bg-amber-500/20 text-amber-300'
                                    : t.status === 'completed'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-red-500/15 text-red-400'
                                }`}
                              >
                                {t.status}
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-black text-white tabular-nums">
                              {formatRupees(t.amount)}
                            </p>
                            {t.type === 'withdraw' && (t.payout_details?.upi_id || t.payout_details?.account_number) ? (
                              <div className="mt-1.5 rounded-lg bg-[#121316] border border-amber-500/30 px-2.5 py-2 space-y-1">
                                {t.payout_details.upi_id ? (
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="min-w-0">
                                      <span className="text-[10px] font-bold uppercase text-amber-300">Pay to UPI: </span>
                                      <span className="font-mono text-xs font-extrabold text-emerald-400 break-all">
                                        {t.payout_details.upi_id}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(t.payout_details.upi_id);
                                          setCopiedTxId(t.id);
                                          notify(`Copied UPI: ${t.payout_details.upi_id}`, 'success');
                                          setTimeout(() => setCopiedTxId(null), 1500);
                                        }}
                                        className="inline-flex items-center gap-1 rounded bg-[#262930] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#32363f]"
                                      >
                                        {copiedTxId === t.id ? (
                                          <RiCheckLine className="h-3 w-3 text-emerald-400" />
                                        ) : (
                                          <RiFileCopyLine className="h-3 w-3" />
                                        )}
                                        <span>{copiedTxId === t.id ? 'Copied' : 'Copy UPI'}</span>
                                      </button>
                                      {t.status === 'pending' && (
                                        <a
                                          href={`upi://pay?pa=${encodeURIComponent(t.payout_details.upi_id)}&pn=${encodeURIComponent(t.username)}&am=${(t.amount / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Dubai.Game ${t.reference_id}`)}`}
                                          className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                                        >
                                          <RiExternalLinkLine className="h-3 w-3" /> Pay UPI
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="text-[11px] text-gray-200 space-y-0.5">
                                      <p>
                                        <span className="text-[10px] font-bold uppercase text-amber-300">Bank: </span>
                                        <span className="font-bold text-white">{t.payout_details.bank_name}</span>
                                        {t.payout_details.holder_name && (
                                          <span className="text-gray-400"> ({t.payout_details.holder_name})</span>
                                        )}
                                      </p>
                                      <p className="font-mono text-xs font-extrabold text-emerald-400">
                                        A/C: {t.payout_details.account_number} • IFSC: {t.payout_details.ifsc}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const text = `${t.payout_details.account_number} (${t.payout_details.ifsc})`;
                                        navigator.clipboard?.writeText(t.payout_details.account_number);
                                        setCopiedTxId(t.id);
                                        notify(`Copied A/C: ${text}`, 'success');
                                        setTimeout(() => setCopiedTxId(null), 1500);
                                      }}
                                      className="inline-flex items-center gap-1 rounded bg-[#262930] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#32363f]"
                                    >
                                      {copiedTxId === t.id ? (
                                        <RiCheckLine className="h-3 w-3 text-emerald-400" />
                                      ) : (
                                        <RiFileCopyLine className="h-3 w-3" />
                                      )}
                                      <span>{copiedTxId === t.id ? 'Copied' : 'Copy A/C'}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-[11px] text-gray-400 truncate">{t.note}</p>
                            )}
                            <p className="mt-1 text-[10px] font-mono text-gray-500">Ref: {t.reference_id}</p>
                          </div>

                          {t.status === 'pending' && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleTxAction(t.id, 'approve')}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#16a34a] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803d]"
                                title="Approve"
                              >
                                <RiCheckboxCircleFill className="h-4 w-4" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTxAction(t.id, 'reject')}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#dc2626] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#b91c1c]"
                                title="Reject"
                              >
                                <RiCloseCircleFill className="h-4 w-4" /> Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Player Wallets (Real-Time) */}
                <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#262930]">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        Live Player Wallets ({usersList.length})
                      </span>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-400">
                        LIVE
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-emerald-400 tabular-nums">
                        Total: {formatRupees(usersList.reduce((s, u) => s + (u.balance || 0), 0))}
                      </span>
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search user..."
                        className="w-32 rounded-md bg-[#121316] px-2.5 py-1 text-[11px] text-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="divide-y divide-[#262930] max-h-72 overflow-y-auto no-scrollbar">
                    {usersList
                      .filter((u) => {
                        const q = userSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          u.username.toLowerCase().includes(q) ||
                          (u.contact || '').toLowerCase().includes(q)
                        );
                      })
                      .map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-white/[0.02]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-white">@{u.username}</span>
                              {u.role === 'admin' && (
                                <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-purple-300">
                                  Admin
                                </span>
                              )}
                              <span className="text-[10px] text-gray-500 truncate">{u.contact}</span>
                            </div>
                            <p className="mt-0.5 text-[10px] text-gray-400 tabular-nums">
                              Deposited: {formatRupees(u.total_deposited || 0)} • Wagered:{' '}
                              {formatRupees(u.total_wagered || 0)}
                              {(u.remaining_wager || 0) > 0 && (
                                <span className="ml-1.5 font-bold text-amber-300">
                                  • Need to bet: {formatRupees(u.remaining_wager)}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right tabular-nums">
                              <p className="text-sm font-black text-emerald-400">
                                {formatRupees(u.balance)}
                              </p>
                              {u.locked_balance > 0 && (
                                <p className="text-[10px] font-semibold text-amber-300">
                                  Locked: {formatRupees(u.locked_balance)}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleInspectUserBets(u)}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold ${
                                  betHistoryUser?.id === u.id
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-[#121316] text-blue-300 hover:text-white'
                                }`}
                              >
                                <RiHistoryLine className="h-3 w-3" /> Bets
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setWagerUser(u.username);
                                  setTimeout(() => {
                                    wagerFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                                  }, 40);
                                }}
                                className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                                  wagerUser === u.username
                                    ? 'bg-amber-500 text-gray-950'
                                    : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                                }`}
                              >
                                + Wager
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdjustUser(u.username)}
                                className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                                  adjustUser === u.username
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-[#121316] text-gray-300 hover:text-white'
                                }`}
                              >
                                Adjust
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Player Bet History Inspector */}
                <div ref={betHistoryRef} className="rounded-xl bg-[#1b1d22] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#262930]">
                    <div className="flex items-center gap-2">
                      <RiHistoryLine className="h-4 w-4 text-blue-400" />
                      <span className="text-xs font-bold text-white">Player Bet History</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={betHistoryUser?.id || ''}
                        onChange={(e) => {
                          const found = usersList.find((u) => String(u.id) === e.target.value);
                          if (found) {
                            handleInspectUserBets(found);
                          } else {
                            setBetHistoryUser(null);
                            setBetHistoryData(null);
                          }
                        }}
                        className="rounded-lg bg-[#121316] px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
                      >
                        <option value="">Select a player...</option>
                        {usersList.map((u) => (
                          <option key={u.id} value={u.id}>
                            @{u.username} ({formatRupees(u.balance)})
                          </option>
                        ))}
                      </select>
                      {betHistoryUser && (
                        <button
                          type="button"
                          onClick={() => {
                            setBetHistoryUser(null);
                            setBetHistoryData(null);
                          }}
                          className="rounded-md bg-[#262930] p-1 text-gray-300 hover:text-white"
                          title="Close bet history"
                        >
                          <RiCloseLine className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {!betHistoryUser ? (
                    <p className="py-8 text-center text-xs text-gray-400">
                      Click <span className="font-bold text-blue-300">Bets</span> on any player above or choose a player from the dropdown to inspect their full bet history.
                    </p>
                  ) : (
                    <div className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#121316] px-3.5 py-2.5">
                        <div>
                          <p className="text-xs font-extrabold text-white">
                            @{betHistoryData?.user?.username || betHistoryUser.username}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            {betHistoryData?.user?.contact || betHistoryUser.contact}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="text-xs font-black text-emerald-400">
                            Wallet: {formatRupees(betHistoryData?.user?.balance ?? betHistoryUser.balance)}
                          </p>
                          <p className="text-[10px] text-gray-400">
                            Net P/L:{' '}
                            <span
                              className={`font-bold ${
                                (betHistoryData?.summary?.netProfit || 0) >= 0
                                  ? 'text-emerald-400'
                                  : 'text-red-400'
                              }`}
                            >
                              {(betHistoryData?.summary?.netProfit || 0) >= 0 ? '+' : ''}
                              {formatRupees(betHistoryData?.summary?.netProfit || 0)}
                            </span>
                          </p>
                        </div>
                      </div>

                      {betHistoryData?.summary && (
                        <div className="grid grid-cols-4 gap-2 text-center">
                          <div className="rounded-lg bg-[#121316] p-2">
                            <p className="text-[10px] text-gray-400">Total Bets</p>
                            <p className="text-xs font-extrabold text-white tabular-nums">
                              {betHistoryData.summary.totalBets}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#121316] p-2">
                            <p className="text-[10px] text-gray-400">W / L</p>
                            <p className="text-xs font-extrabold tabular-nums">
                              <span className="text-emerald-400">{betHistoryData.summary.wonBets}</span>
                              <span className="text-gray-500"> / </span>
                              <span className="text-red-400">{betHistoryData.summary.lostBets}</span>
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#121316] p-2">
                            <p className="text-[10px] text-gray-400">Staked</p>
                            <p className="text-xs font-extrabold text-white tabular-nums">
                              {formatRupees(betHistoryData.summary.totalStaked)}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#121316] p-2">
                            <p className="text-[10px] text-gray-400">Won</p>
                            <p className="text-xs font-extrabold text-emerald-400 tabular-nums">
                              {formatRupees(betHistoryData.summary.totalPayout)}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1">
                          {['all', '30s', '1m', '3m', '5m'].map((rk) => (
                            <button
                              key={rk}
                              type="button"
                              onClick={() => {
                                setBetHistoryRoom(rk);
                                setBetHistoryPage(1);
                              }}
                              className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${
                                betHistoryRoom === rk
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-[#121316] text-gray-400 hover:text-white'
                              }`}
                            >
                              {rk}
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {['all', 'won', 'lost', 'pending'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => {
                                setBetHistoryStatus(st);
                                setBetHistoryPage(1);
                              }}
                              className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${
                                betHistoryStatus === st
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-[#121316] text-gray-400 hover:text-white'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>

                      {betHistoryLoading ? (
                        <p className="py-6 text-center text-xs text-gray-400">Loading player bets...</p>
                      ) : (betHistoryData?.bets || []).length === 0 ? (
                        <p className="py-6 text-center text-xs text-gray-500">No matching bets found for this player.</p>
                      ) : (
                        <div className="divide-y divide-[#262930] rounded-xl bg-[#121316] max-h-80 overflow-y-auto no-scrollbar">
                          {betHistoryData.bets.map((b) => (
                            <div key={b.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="rounded bg-[#262930] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                                    {b.bet_value}
                                  </span>
                                  <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-blue-300">
                                    {b.room}
                                  </span>
                                  <span className="font-mono text-[10px] text-gray-400 tabular-nums">
                                    {b.period_id}
                                  </span>
                                  {b.winning_number !== null && b.winning_number !== undefined && (
                                    <span className="text-[10px] text-gray-300">
                                      • Draw #{b.winning_number} ({b.winning_size})
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 text-[10px] text-gray-400 tabular-nums">
                                  Stake: {formatRupees(b.total_amount)} (X{b.multiplier}) •{' '}
                                  {new Date(b.created_at).toLocaleString()}
                                </p>
                                {b.balance_before !== null && b.balance_before !== undefined && (
                                  <p className="mt-0.5 text-[10px] text-sky-300 tabular-nums">
                                    Balance: {formatRupees(b.balance_before)} → {formatRupees(b.balance_after ?? (b.balance_before - b.total_amount))}
                                    {b.balance_after_win !== null && b.balance_after_win !== undefined && (
                                      <span className="text-emerald-300">
                                        {' '}• After Win: {formatRupees(b.balance_after_win)}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>
                              <div className="text-right shrink-0 tabular-nums">
                                {b.status === 'pending' && (
                                  <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                                    Pending
                                  </span>
                                )}
                                {b.status === 'won' && (
                                  <span className="text-xs font-extrabold text-emerald-400">
                                    +{formatRupees(b.payout_amount)}
                                  </span>
                                )}
                                {b.status === 'lost' && (
                                  <span className="text-xs font-bold text-red-400">
                                    -{formatRupees(b.total_amount)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {betHistoryData?.totalPages > 1 && (
                        <div className="flex items-center justify-between text-xs pt-1">
                          <button
                            type="button"
                            disabled={betHistoryPage <= 1}
                            onClick={() => setBetHistoryPage((p) => Math.max(1, p - 1))}
                            className="rounded-md bg-[#121316] px-3 py-1 font-semibold text-gray-200 disabled:opacity-35"
                          >
                            Prev
                          </button>
                          <span className="text-[11px] font-semibold text-gray-400 tabular-nums">
                            Page {betHistoryPage} / {betHistoryData.totalPages} ({betHistoryData.total} bets)
                          </span>
                          <button
                            type="button"
                            disabled={betHistoryPage >= betHistoryData.totalPages}
                            onClick={() => setBetHistoryPage((p) => p + 1)}
                            className="rounded-md bg-[#121316] px-3 py-1 font-semibold text-gray-200 disabled:opacity-35"
                          >
                            Next
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Mini-Games Control & Profit (Spin, Mines & Card Flip) */}
                <div className="rounded-xl bg-[#1b1d22] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-white">Mini-Games Control (Spin, Mines &amp; Card Flip)</h3>
                    <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-purple-300">
                      Mode: {data?.miniGames?.mode || 'fair'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-[#121316] p-2">
                      <p className="text-[10px] text-gray-400">All Arcade Net</p>
                      <p className="mt-0.5 text-xs font-extrabold text-emerald-400 tabular-nums">
                        {formatRupees((data?.miniGames?.allWagered || 0) - (data?.miniGames?.allWon || 0))}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#121316] p-2">
                      <p className="text-[10px] text-gray-400">Mines Net</p>
                      <p className="mt-0.5 text-xs font-extrabold text-emerald-400 tabular-nums">
                        {formatRupees((data?.miniGames?.minesWagered || 0) - (data?.miniGames?.minesWon || 0))}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#121316] p-2">
                      <p className="text-[10px] text-gray-400">Spin Payouts</p>
                      <p className="mt-0.5 text-xs font-extrabold text-amber-300 tabular-nums">
                        {formatRupees(data?.miniGames?.spinGiven || 0)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { key: 'fair', label: 'Fair RNG' },
                      { key: 'house_protect', label: 'House Protect' },
                      { key: 'high_reward', label: 'High Reward' },
                    ].map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        disabled={busy}
                        onClick={() => handleMiniGameSetting({ mode: m.key })}
                        className={`rounded-lg py-2 text-[11px] font-bold transition ${
                          (data?.miniGames?.mode || 'fair') === m.key
                            ? 'bg-purple-600 text-white'
                            : 'bg-[#121316] text-gray-300 hover:bg-[#262930]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#121316] p-2.5 text-xs">
                    <span className="text-gray-300 font-semibold">Next Lucky Spin Override:</span>
                    <select
                      value={data?.miniGames?.nextSpinPrize || 'auto'}
                      onChange={(e) => handleMiniGameSetting({ nextSpinPrize: e.target.value })}
                      className="rounded-md bg-[#1b1d22] px-2.5 py-1 text-xs font-bold text-amber-300 outline-none"
                    >
                      <option value="auto">Auto (Weighted)</option>
                      <option value="0">Try Again (₹0)</option>
                      <option value="1000">₹10</option>
                      <option value="2000">₹20</option>
                      <option value="5000">₹50</option>
                      <option value="10000">₹100</option>
                      <option value="15000">₹150</option>
                      <option value="25000">₹250</option>
                      <option value="50000">₹500</option>
                    </select>
                  </div>

                  <form onSubmit={handleGrantSpin} className="flex gap-2">
                    <select
                      value={grantSpinUser || usersList[0]?.username || ''}
                      onChange={(e) => setGrantSpinUser(e.target.value)}
                      className="flex-1 rounded-lg bg-[#121316] px-2.5 py-2 text-xs font-semibold text-white outline-none"
                    >
                      {usersList.map((u) => (
                        <option key={u.id} value={u.username}>
                          @{u.username}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={grantSpinsCount}
                      onChange={(e) => setGrantSpinsCount(e.target.value)}
                      className="w-16 rounded-lg bg-[#121316] px-2.5 py-2 text-xs font-bold text-white outline-none tabular-nums text-center"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-[#16a34a] px-3 py-2 text-xs font-bold text-white hover:bg-[#15803d]"
                    >
                      + Grant Spins
                    </button>
                  </form>

                  {/* Mini Roulette 15s Override */}
                  {data?.miniRoulette?.nextSlot && (
                    <div className="rounded-lg bg-[#121316] p-3 space-y-2 border-t border-[#262930]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">
                          Mini Roulette 15s • Next: #{data.miniRoulette.nextSlot.slot} ({data.miniRoulette.nextSlot.color})
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSetRouletteSlot(null, true)}
                          className="rounded bg-[#262930] px-2 py-1 text-[10px] font-bold text-gray-200 hover:text-white"
                        >
                          Randomize
                        </button>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {Array.from({ length: 15 }, (_, s) => (
                          <button
                            key={s}
                            type="button"
                            disabled={busy}
                            onClick={() => handleSetRouletteSlot(s, false)}
                            className={`rounded py-1.5 text-[11px] font-extrabold ${
                              data.miniRoulette.nextSlot.slot === s
                                ? 'bg-amber-400 text-gray-950'
                                : 'bg-[#1b1d22] text-gray-300 hover:bg-[#262930]'
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Withdrawal Wager Requirement Control (Need to Bet Before Withdrawal) */}
                <form
                  ref={wagerFormRef}
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleWagerAdjust('add');
                  }}
                  className="rounded-xl bg-[#1b1d22] border border-amber-500/20 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold text-white">Withdrawal Wager Control (Need to Bet Before Withdrawal)</h3>
                      <p className="text-[10px] text-gray-400">
                        Add extra betting requirement before a player can withdraw.
                      </p>
                    </div>
                    {(() => {
                      const activeWagerTarget = usersList.find(
                        (u) => u.username === (wagerUser || usersList[0]?.username)
                      );
                      if (!activeWagerTarget) return null;
                      return (
                        <span className="rounded-md bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 tabular-nums">
                          Need to bet: {formatRupees(activeWagerTarget.remaining_wager || 0)}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={wagerUser || usersList[0]?.username || ''}
                      onChange={(e) => setWagerUser(e.target.value)}
                      className="rounded-lg bg-[#121316] px-3 py-2 text-xs font-semibold text-white outline-none"
                    >
                      {usersList.map((u) => (
                        <option key={u.id} value={u.username}>
                          @{u.username} (Need to bet: {formatRupees(u.remaining_wager || 0)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      value={wagerAmount}
                      onChange={(e) => setWagerAmount(e.target.value)}
                      placeholder="Add wager ₹"
                      className="rounded-lg bg-[#121316] px-3 py-2 text-xs font-bold text-white outline-none tabular-nums"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {[500, 1000, 2000, 5000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setWagerAmount(amt)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                            Number(wagerAmount) === amt
                              ? 'bg-amber-500 text-gray-950'
                              : 'bg-[#121316] text-gray-300 hover:bg-[#262930]'
                          }`}
                        >
                          ₹{amt.toLocaleString('en-IN')}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleWagerAdjust('clear')}
                        className="rounded-lg bg-[#262930] px-3 py-2 text-xs font-bold text-gray-200 hover:bg-[#32363f]"
                      >
                        Clear Wager
                      </button>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-extrabold text-gray-950 hover:bg-amber-400"
                      >
                        + Add Wager
                      </button>
                    </div>
                  </div>
                </form>

                {/* Direct Admin Wallet Credit / Debit */}
                <form onSubmit={handleWalletAdjust} className="rounded-xl bg-[#1b1d22] p-4 space-y-3">
                  <h3 className="text-xs font-bold text-white">Manual Player Deposit / Withdrawal Adjustment</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={adjustUser || usersList[0]?.username || ''}
                      onChange={(e) => setAdjustUser(e.target.value)}
                      className="rounded-lg bg-[#121316] px-3 py-2 text-xs font-semibold text-white outline-none"
                    >
                      {usersList.map((u) => (
                        <option key={u.id} value={u.username}>
                          @{u.username} ({formatRupees(u.balance)})
                        </option>
                      ))}
                    </select>
                    <select
                      value={adjustAction}
                      onChange={(e) => setAdjustAction(e.target.value)}
                      className="rounded-lg bg-[#121316] px-3 py-2 text-xs font-bold text-white outline-none"
                    >
                      <option value="credit">Credit (+ Deposit)</option>
                      <option value="debit">Debit (- Withdraw)</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={1000000}
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      placeholder="Amount ₹"
                      className="rounded-lg bg-[#121316] px-3 py-2 text-xs font-bold text-white outline-none tabular-nums"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={adjustNote}
                      onChange={(e) => setAdjustNote(e.target.value)}
                      placeholder="Optional note / reason (e.g. Manual UPI verified)"
                      className="flex-1 rounded-lg bg-[#121316] px-3 py-2 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className={`rounded-lg px-4 py-2 text-xs font-bold text-white ${
                        adjustAction === 'credit'
                          ? 'bg-[#16a34a] hover:bg-[#15803d]'
                          : 'bg-[#dc2626] hover:bg-[#b91c1c]'
                      }`}
                    >
                      {adjustAction === 'credit' ? 'Credit Wallet' : 'Debit Wallet'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
