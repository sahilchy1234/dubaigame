import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  FcHome,
  FcCalendar,
  FcConferenceCall,
  FcBusinessman,
  FcOnlineSupport,
  FcAdvertising,
} from 'react-icons/fc';
import {
  FaDice,
  FaShieldHalved,
  FaRightToBracket,
  FaVolumeHigh,
  FaVolumeXmark,
} from 'react-icons/fa6';
import { AppProvider, useApp } from './context/AppContext';
import { apiFetch, formatRupees } from './utils/api';
import { playTone } from './utils/sound';
import WalletCard from './components/WalletCard';
import TimerBanner from './components/TimerBanner';
import BettingBoard from './components/BettingBoard';
import HistoryTabs from './components/HistoryTabs';
import ToastStack from './components/ToastStack';

const BetModal = lazy(() => import('./components/BetModal'));
const DepositModal = lazy(() => import('./components/DepositModal'));
const WithdrawModal = lazy(() => import('./components/WithdrawModal'));
const AuthModal = lazy(() => import('./components/AuthModal'));
const LedgerModal = lazy(() => import('./components/LedgerModal'));
const HowToPlayModal = lazy(() => import('./components/HowToPlayModal'));
const ResultModal = lazy(() => import('./components/ResultModal'));
const HomePage = lazy(() => import('./pages/HomePage'));
const ActivityPage = lazy(() => import('./pages/ActivityPage'));
const WalletPage = lazy(() => import('./pages/WalletPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const ReferralPage = lazy(() => import('./pages/ReferralPage'));
const MiniGamesPage = lazy(() => import('./pages/MiniGamesPage'));

function PageFallback() {
  return (
    <div className="space-y-3 py-2 animate-pulse">
      <div className="h-32 rounded-xl bg-[#1b1d22]" />
      <div className="h-24 rounded-xl bg-[#1b1d22]" />
      <div className="h-40 rounded-xl bg-[#1b1d22]" />
    </div>
  );
}

const NAV_ITEMS = [
  { key: 'home', label: 'Home', icon: FcHome },
  { key: 'activity', label: 'Activity', icon: FcCalendar },
  { key: 'game', label: 'WinGo', icon: FaDice, isCenter: true },
  { key: 'referral', label: 'Promotion', icon: FcConferenceCall },
  { key: 'profile', label: 'Account', icon: FcBusinessman },
];

function GameShell() {
  const {
    user,
    wallet,
    rooms,
    activeRoom,
    soundEnabled,
    setSoundEnabled,
    toasts,
    notify,
    dismissToast,
    lastSettled,
    authReady,
    refreshWallet,
    wsConnected,
    isOnline,
    vipReadyCount,
  } = useApp();

  const [isAdminRoute, setIsAdminRoute] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname.startsWith('/admin') : false
  );
  const [page, setPage] = useState('game');
  const [miniGameTab, setMiniGameTab] = useState('spin');

  const openMiniGame = useCallback((tabKey = 'spin') => {
    setMiniGameTab(tabKey);
    setPage('minigames');
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref && ref.trim()) {
      localStorage.setItem('dubaigame_ref', ref.trim().toUpperCase());
    }
    const onPopState = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openAdminPage = () => {
    window.history.pushState({}, '', '/admin');
    setIsAdminRoute(true);
  };

  const closeAdminPage = () => {
    window.history.pushState({}, '', '/');
    setIsAdminRoute(false);
  };
  const [selectedMultiplier, setSelectedMultiplier] = useState(1);
  const [betSelection, setBetSelection] = useState(null);
  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [settledResult, setSettledResult] = useState(null);
  const resultQueueRef = useRef([]);
  const shownPeriodsRef = useRef(new Set());
  const watchedRoundsRef = useRef(new Map());
  const inFlightChecksRef = useRef(new Set());
  const prevPeriodRef = useRef({});

  const [historyRounds, setHistoryRounds] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [chartData, setChartData] = useState(null);
  const [chartPage, setChartPage] = useState(1);
  const [myBets, setMyBets] = useState([]);
  const [myFilter, setMyFilter] = useState('all');
  const [myAllRooms, setMyAllRooms] = useState(false);

  const HISTORY_LIMIT = 15;
  const CHART_LIMIT = 20;
  const historyTotalPages = Math.max(1, Math.ceil(historyTotal / HISTORY_LIMIT));
  const chartTotalPages = Math.max(1, Math.ceil((chartData?.total || 0) / CHART_LIMIT));

  useEffect(() => {
    setHistoryPage(1);
    setChartPage(1);
  }, [activeRoom]);

  const fetchRoomData = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const offset = (historyPage - 1) * HISTORY_LIMIT;
      const chartOffset = (chartPage - 1) * CHART_LIMIT;
      const [histRes, chartRes] = await Promise.all([
        apiFetch(`/api/game/history?room=${activeRoom}&limit=${HISTORY_LIMIT}&offset=${offset}`),
        apiFetch(`/api/game/chart?room=${activeRoom}&limit=${CHART_LIMIT}&offset=${chartOffset}`),
      ]);
      setHistoryRounds(histRes.rounds || []);
      setHistoryTotal(histRes.total || 0);
      setChartData(chartRes);

      if (user) {
        const roomParam = myAllRooms ? 'all' : activeRoom;
        const myRes = await apiFetch(
          `/api/game/my-bets?room=${roomParam}&status=${myFilter}&limit=30`
        );
        const fetchedBets = myRes.bets || [];
        setMyBets(fetchedBets);
        for (const b of fetchedBets) {
          if (b.status === 'pending' && b.room && b.period_id) {
            const key = `${b.room}:${b.period_id}`;
            if (!shownPeriodsRef.current.has(key)) {
              watchedRoundsRef.current.set(key, { room: b.room, periodId: b.period_id });
            }
          }
        }
      } else {
        setMyBets([]);
      }
    } catch {
      // ignore transient
    } finally {
      setLoadingHistory(false);
    }
  }, [activeRoom, historyPage, chartPage, myFilter, myAllRooms, user]);

  useEffect(() => {
    fetchRoomData();
  }, [fetchRoomData]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page]);

  // Sync persisted watched/shown rounds per user so popups survive refreshes & brief disconnects
  useEffect(() => {
    if (!user?.id) {
      shownPeriodsRef.current = new Set();
      watchedRoundsRef.current = new Map();
      resultQueueRef.current = [];
      setSettledResult(null);
      return;
    }
    try {
      const shownRaw = JSON.parse(localStorage.getItem(`dubaigame_shown_${user.id}`) || '[]');
      shownPeriodsRef.current = new Set(Array.isArray(shownRaw) ? shownRaw : []);
      const watchRaw = JSON.parse(localStorage.getItem(`dubaigame_watch_${user.id}`) || '[]');
      const nextWatch = new Map();
      if (Array.isArray(watchRaw)) {
        for (const item of watchRaw) {
          if (item?.room && item?.periodId) {
            nextWatch.set(`${item.room}:${item.periodId}`, item);
          }
        }
      }
      watchedRoundsRef.current = nextWatch;
    } catch {
      shownPeriodsRef.current = new Set();
      watchedRoundsRef.current = new Map();
    }
  }, [user?.id]);

  const persistRoundTrackers = useCallback((uid) => {
    if (!uid) return;
    try {
      const shownArr = Array.from(shownPeriodsRef.current).slice(-60);
      localStorage.setItem(`dubaigame_shown_${uid}`, JSON.stringify(shownArr));
      const watchArr = Array.from(watchedRoundsRef.current.values()).slice(-20);
      localStorage.setItem(`dubaigame_watch_${uid}`, JSON.stringify(watchArr));
    } catch {
      // ignore storage quota
    }
  }, []);

  const enqueueSettledPopup = useCallback(
    (roundMeta, roundBets) => {
      if (!user?.id || !roundMeta?.room || !roundMeta?.period_id || !roundBets?.length) return;
      const key = `${roundMeta.room}:${roundMeta.period_id}`;
      if (shownPeriodsRef.current.has(key)) return;

      shownPeriodsRef.current.add(key);
      watchedRoundsRef.current.delete(key);
      persistRoundTrackers(user.id);

      const wonAny = roundBets.some((b) => (b.payout_amount || 0) > 0);
      playTone(wonAny ? 'win' : 'loss', soundEnabled);

      const payload = { round: roundMeta, bets: roundBets };
      setSettledResult((curr) => {
        if (!curr) return payload;
        const currKey = `${curr.round?.room}:${curr.round?.period_id}`;
        if (currKey === key) return curr;
        if (!resultQueueRef.current.some((q) => `${q.round?.room}:${q.round?.period_id}` === key)) {
          resultQueueRef.current.push(payload);
        }
        return curr;
      });
    },
    [user?.id, soundEnabled, persistRoundTrackers]
  );

  const handleCloseResult = useCallback(() => {
    if (resultQueueRef.current.length > 0) {
      const next = resultQueueRef.current.shift();
      setSettledResult(next);
    } else {
      setSettledResult(null);
    }
  }, []);

  const checkAndPopupRound = useCallback(
    async (roomKey, periodId, knownRound = null) => {
      if (!user?.id || !roomKey || !periodId) return;
      const key = `${roomKey}:${periodId}`;
      if (shownPeriodsRef.current.has(key) || inFlightChecksRef.current.has(key)) return;
      inFlightChecksRef.current.add(key);

      try {
        const res = await apiFetch(`/api/game/my-bets?room=${roomKey}&limit=50`);
        const allForRoom = res.bets || [];
        const roundBets = allForRoom.filter(
          (b) => b.period_id === periodId && b.status !== 'pending'
        );

        if (roundBets.length > 0) {
          const sample = roundBets[0];
          const roundMeta = knownRound || {
            room: roomKey,
            period_id: periodId,
            winning_number: sample.winning_number,
            color: sample.round_color,
            size: sample.round_size,
          };
          enqueueSettledPopup(roundMeta, roundBets);
          refreshWallet();
          fetchRoomData();
        }
      } catch {
        // leave key un-marked so next WS tick / focus / poll can retry cleanly
      } finally {
        inFlightChecksRef.current.delete(key);
      }
    },
    [user?.id, enqueueSettledPopup, refreshWallet, fetchRoomData]
  );

  const handleBetPlaced = useCallback(
    (placedBet) => {
      const r = placedBet?.room || activeRoom;
      const p = placedBet?.period_id || rooms[r]?.periodId;
      if (user?.id && r && p) {
        watchedRoundsRef.current.set(`${r}:${p}`, { room: r, periodId: p });
        persistRoundTrackers(user.id);
      }
      fetchRoomData();
    },
    [activeRoom, rooms, user?.id, persistRoundTrackers, fetchRoomData]
  );

  useEffect(() => {
    if (!lastSettled) return;
    const uid = user?.id;
    const key = `${lastSettled.room}:${lastSettled.period_id}`;
    const isAffected =
      uid &&
      (lastSettled.affectedUserIds?.some((id) => Number(id) === Number(uid)) ||
        watchedRoundsRef.current.has(key));

    if (lastSettled.room === activeRoom) {
      fetchRoomData();
      if (!isAffected && page === 'game') {
        const colorName = (lastSettled.color || '').replace('_', '+').toUpperCase();
        notify(
          `WinGo ${lastSettled.room} Result: #${lastSettled.winning_number} • ${String(lastSettled.size).toUpperCase()} (${colorName})`,
          'info'
        );
      }
    }

    if (isAffected) {
      checkAndPopupRound(lastSettled.room, lastSettled.period_id, lastSettled);
    }
  }, [lastSettled, activeRoom, user?.id, page, notify, fetchRoomData, checkAndPopupRound]);

  // Fallback across all rooms: if any room rolls over (e.g. missed WS round_settled or HTTP poll), check watched & active rounds
  useEffect(() => {
    const roomKeys = Object.keys(rooms || {});
    if (roomKeys.length === 0) return;

    for (const rk of roomKeys) {
      const nextPeriod = rooms[rk]?.periodId;
      if (!nextPeriod) continue;
      const prev = prevPeriodRef.current[rk];
      prevPeriodRef.current[rk] = nextPeriod;

      if (prev && prev !== nextPeriod) {
        if (rk === activeRoom) {
          fetchRoomData();
          if (user?.id) refreshWallet();
        }
        const watchKey = `${rk}:${prev}`;
        if (user?.id && (watchedRoundsRef.current.has(watchKey) || rk === activeRoom)) {
          checkAndPopupRound(rk, prev);
        }
      }
    }
  }, [rooms, activeRoom, user?.id, fetchRoomData, refreshWallet, checkAndPopupRound]);

  // Check any watched pending rounds on login/mount, WS reconnect, or when user switches back to tab
  useEffect(() => {
    if (!user?.id) return;
    const checkAllWatched = () => {
      for (const entry of watchedRoundsRef.current.values()) {
        checkAndPopupRound(entry.room, entry.periodId);
      }
    };
    checkAllWatched();
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        checkAllWatched();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [user?.id, wsConnected, checkAndPopupRound]);

  const requireLoginThen = useCallback(
    (fn) => {
      if (!user) {
        setShowAuth(true);
        return;
      }
      fn();
    },
    [user]
  );

  const handleOpenDeposit = useCallback(() => requireLoginThen(() => setShowDeposit(true)), [requireLoginThen]);
  const handleOpenWithdraw = useCallback(() => requireLoginThen(() => setShowWithdraw(true)), [requireLoginThen]);
  const handleOpenLedger = useCallback(() => requireLoginThen(() => setShowLedger(true)), [requireLoginThen]);
  const handleOpenHowToPlay = useCallback(() => setShowHowToPlay(true), []);
  const handleSelectBet = useCallback((sel) => requireLoginThen(() => setBetSelection(sel)), [requireLoginThen]);
  const handleToggleAllRooms = useCallback(() => setMyAllRooms((v) => !v), []);

  if (isAdminRoute) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#0c0d10]" />}>
        <AdminPage onOpenAuth={() => setShowAuth(true)} onBackToGame={closeAdminPage} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c0d10] flex justify-center">
      {/* Classic Dark Mobile-first 430px App Shell */}
      <div className="w-full max-w-[430px] min-h-screen bg-[#16181d] flex flex-col pb-24">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between bg-[#16181d] px-4 py-3 border-b border-[#262930]">
          <button
            type="button"
            onClick={() => setPage('home')}
            className="flex items-center gap-2 text-left"
          >
            <span className="text-base font-black tracking-wide text-white">
              Dubai<span className="text-emerald-400">.Game</span>
            </span>
            <span
              title={wsConnected ? 'Live WebSocket Connected' : 'Syncing...'}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                wsConnected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-300'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {wsConnected ? 'Live' : 'Sync'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            {authReady && user?.role === 'admin' && (
              <button
                type="button"
                onClick={openAdminPage}
                className="flex items-center gap-1 rounded-lg bg-purple-500/20 px-2.5 py-1 text-xs font-bold text-purple-300 hover:bg-purple-500/30 transition"
              >
                <FaShieldHalved className="h-3.5 w-3.5" />
                <span>Admin</span>
              </button>
            )}
            {authReady &&
              (user ? (
                <button
                  type="button"
                  onClick={() => setPage('profile')}
                  className="flex items-center gap-1.5 rounded-lg bg-[#1b1d22] px-2.5 py-1 text-xs font-semibold text-gray-200 hover:text-white"
                >
                  {user.role === 'admin' && <FaShieldHalved className="h-3.5 w-3.5 text-purple-300" />}
                  <span>{user.username}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAuth(true)}
                  className="flex items-center gap-1 rounded-lg bg-[#16a34a] px-3 py-1 text-xs font-bold text-white hover:bg-[#15803d]"
                >
                  <FaRightToBracket className="h-3.5 w-3.5" /> Login
                </button>
              ))}
            <button
              type="button"
              onClick={() => setShowHowToPlay(true)}
              className="rounded-lg bg-[#1b1d22] p-1.5 text-gray-400 hover:text-white"
              title="Rules & Support"
            >
              <FcOnlineSupport className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="rounded-lg bg-[#1b1d22] p-1.5 text-gray-400 hover:text-white"
              title="Toggle Sound"
            >
              {soundEnabled ? <FaVolumeHigh className="h-4 w-4 text-emerald-400" /> : <FaVolumeXmark className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-[#dc2626] px-3 py-1.5 text-center text-[11px] font-bold text-white">
            You are offline — waiting for connection to resync...
          </div>
        )}

        {/* Active Page View */}
        <main className="px-3 pt-3 space-y-3 flex-1">
          <Suspense fallback={<PageFallback />}>
            {page === 'home' && (
              <HomePage
                onNavigate={setPage}
                onOpenMiniGame={openMiniGame}
                onOpenDeposit={handleOpenDeposit}
                onOpenAuth={() => setShowAuth(true)}
              />
            )}

            {page === 'game' && (
              <>
                <WalletCard
                  onOpenDeposit={handleOpenDeposit}
                  onOpenWithdraw={handleOpenWithdraw}
                  onOpenLedger={handleOpenLedger}
                />

                {/* Clean Announcement Strip */}
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1b1d22] border border-[#262930] px-3 py-2">
                  <FcAdvertising className="h-4 w-4 shrink-0" />
                  <div className="flex-1 overflow-hidden text-xs text-gray-300">
                    <div className="animate-marquee">
                      <span className="mr-8">
                        Welcome to Dubai.Game • Instant UPI Deposits • Fair-Play WinGo 30s / 1m / 3m / 5m
                      </span>
                      <span className="mr-8">
                        Welcome to Dubai.Game • Instant UPI Deposits • Fair-Play WinGo 30s / 1m / 3m / 5m
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenHowToPlay}
                    className="shrink-0 rounded-md bg-[#16a34a] px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    Detail
                  </button>
                </div>

                <TimerBanner recentRounds={historyRounds} onOpenHowToPlay={handleOpenHowToPlay} />

                {/* Instant Mini-Games Bar between countdowns */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'spin', label: 'Lucky Spin', sub: 'Free Daily' },
                    { key: 'mines', label: 'Dubai Mines', sub: 'Instant 5x5' },
                    { key: 'flip', label: 'Card Flip', sub: '1.96x–5.5x' },
                  ].map((mg) => (
                    <button
                      key={mg.key}
                      type="button"
                      onClick={() => {
                        playTone('click', soundEnabled);
                        openMiniGame(mg.key);
                      }}
                      className="rounded-xl bg-[#1b1d22] border border-[#262930] px-2.5 py-2 text-left hover:border-emerald-500/45 transition"
                    >
                      <p className="text-[11px] font-extrabold text-white truncate">{mg.label}</p>
                      <p className="text-[9px] font-semibold text-emerald-400 truncate">{mg.sub}</p>
                    </button>
                  ))}
                </div>

                <BettingBoard
                  selectedMultiplier={selectedMultiplier}
                  setSelectedMultiplier={setSelectedMultiplier}
                  onSelectBet={handleSelectBet}
                />

                {/* Active Round Bets Strip */}
                {user && (() => {
                  const currentPeriod = rooms[activeRoom]?.periodId;
                  const liveBets = myBets.filter(
                    (b) => b.room === activeRoom && b.period_id === currentPeriod && b.status === 'pending'
                  );
                  if (liveBets.length === 0) return null;
                  return (
                    <div className="rounded-xl bg-[#1b1d22] px-3.5 py-2.5 flex items-center justify-between gap-2 animate-row-enter">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold uppercase text-emerald-400">Live Bets:</span>
                        {liveBets.map((b) => (
                          <span
                            key={b.id}
                            className="rounded bg-[#121316] px-2 py-0.5 text-[11px] font-bold uppercase text-white tabular-nums"
                          >
                            {b.bet_value} • {formatRupees(b.total_amount)}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <HistoryTabs
                  loading={loadingHistory}
                  historyRounds={historyRounds}
                  historyPage={historyPage}
                  historyTotalPages={historyTotalPages}
                  onHistoryPageChange={setHistoryPage}
                  chartData={chartData}
                  chartPage={chartPage}
                  chartTotalPages={chartTotalPages}
                  onChartPageChange={setChartPage}
                  myBets={myBets}
                  myFilter={myFilter}
                  onMyFilterChange={setMyFilter}
                  myAllRooms={myAllRooms}
                  onMyAllRoomsToggle={handleToggleAllRooms}
                />
              </>
            )}

            {page === 'activity' && <ActivityPage onOpenAuth={() => setShowAuth(true)} onNavigate={setPage} />}

            {page === 'wallet' && (
              <WalletPage
                onOpenDeposit={handleOpenDeposit}
                onOpenAuth={() => setShowAuth(true)}
                onPlayNow={() => setPage('game')}
              />
            )}

            {page === 'referral' && <ReferralPage onOpenAuth={() => setShowAuth(true)} />}

            {page === 'minigames' && (
              <MiniGamesPage
                initialTab={miniGameTab}
                onOpenAuth={() => setShowAuth(true)}
                onOpenDeposit={handleOpenDeposit}
                onBackToWinGo={() => setPage('game')}
              />
            )}

            {page === 'profile' && (
              <ProfilePage
                onOpenAuth={() => setShowAuth(true)}
                onOpenHowToPlay={handleOpenHowToPlay}
                onOpenDeposit={handleOpenDeposit}
                onOpenWithdraw={handleOpenWithdraw}
                onOpenAdmin={openAdminPage}
                onOpenReferral={() => setPage('referral')}
                onOpenWallet={() => setPage('wallet')}
                onOpenLedger={handleOpenLedger}
                onOpenVip={() => setPage('activity')}
                onOpenGame={() => setPage('game')}
              />
            )}
          </Suspense>
        </main>

        {/* Bottom Navigation (with Raised Center WinGo Button) */}
        <nav className="fixed bottom-0 z-30 w-full max-w-[430px] bg-[#16181d] border-t border-[#262930] grid grid-cols-5 items-end">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.key || (item.key === 'profile' && page === 'wallet');
            const showVipDot = item.key === 'activity' && vipReadyCount > 0;
            if (item.isCenter) {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    playTone('click', soundEnabled);
                    setPage(item.key);
                  }}
                  className="relative flex flex-col items-center justify-center pb-2 -mt-5 active:scale-95 transition"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full border-4 border-[#16181d] shadow-lg transition ${
                      active
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-gray-950'
                        : 'bg-gradient-to-b from-[#22c55e] to-[#16a34a] text-white'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`mt-0.5 text-[10px] font-extrabold ${
                      active ? 'text-amber-300' : 'text-gray-300'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  playTone('click', soundEnabled);
                  setPage(item.key);
                }}
                className={`relative flex flex-col items-center justify-center py-2.5 transition active:scale-95 ${
                  active ? 'text-emerald-400' : 'text-gray-500 hover:text-gray-200'
                }`}
              >
                  <div className="relative flex items-center justify-center">
                    <Icon className={`h-[18px] w-[18px] transition-opacity ${active ? 'opacity-100 scale-105' : 'opacity-75'}`} />
                    {showVipDot && (
                      <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-rose-500" />
                    )}
                  </div>
                  <span className="mt-1 text-[10px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Modals */}
      <Suspense fallback={null}>
        {betSelection && (
          <BetModal
            selection={betSelection}
            initialMultiplier={selectedMultiplier}
            onClose={() => setBetSelection(null)}
            onBetPlaced={handleBetPlaced}
            onOpenDeposit={() => setShowDeposit(true)}
          />
        )}
        {showDeposit && <DepositModal onClose={() => setShowDeposit(false)} onSuccess={fetchRoomData} />}
        {showWithdraw && (
          <WithdrawModal
            onClose={() => setShowWithdraw(false)}
            onSuccess={fetchRoomData}
            onPlayNow={() => setPage('game')}
          />
        )}
        {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
        {showLedger && <LedgerModal onClose={() => setShowLedger(false)} />}
        {showHowToPlay && <HowToPlayModal onClose={() => setShowHowToPlay(false)} />}
        {settledResult && <ResultModal result={settledResult} onClose={handleCloseResult} />}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <GameShell />
    </AppProvider>
  );
}
