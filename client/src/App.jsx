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
  const shownPeriodsRef = useRef(new Set());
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
        setMyBets(myRes.bets || []);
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

  useEffect(() => {
    if (!lastSettled) return;
    if (lastSettled.room === activeRoom) {
      fetchRoomData();
      const didBet = user && lastSettled.affectedUserIds?.includes(user.id);
      if (!didBet && page === 'game') {
        const colorName = (lastSettled.color || '').replace('_', '+').toUpperCase();
        notify(
          `WinGo ${lastSettled.room} Result: #${lastSettled.winning_number} • ${String(lastSettled.size).toUpperCase()} (${colorName})`,
          'info'
        );
      }
    }
  }, [lastSettled, activeRoom, user, page, notify, fetchRoomData]);

  // Fallback: if periodId rolls over via tick or HTTP poll (e.g. missed WS round_settled), refresh history & wallet
  const currentPeriodId = rooms[activeRoom]?.periodId;
  useEffect(() => {
    if (!currentPeriodId) return;
    const prev = prevPeriodRef.current[activeRoom];
    prevPeriodRef.current[activeRoom] = currentPeriodId;

    if (prev && prev !== currentPeriodId) {
      fetchRoomData();
      if (user) refreshWallet();
    }
  }, [currentPeriodId, activeRoom, user, fetchRoomData, refreshWallet]);

  useEffect(() => {
    if (!lastSettled || !user) return;
    if (!lastSettled.affectedUserIds?.includes(user.id)) return;

    const key = `${lastSettled.room}:${lastSettled.period_id}`;
    if (shownPeriodsRef.current.has(key)) return;
    shownPeriodsRef.current.add(key);

    apiFetch(`/api/game/my-bets?room=${lastSettled.room}&limit=20`)
      .then((res) => {
        const roundBets = (res.bets || []).filter((b) => b.period_id === lastSettled.period_id);
        if (roundBets.length > 0) {
          setSettledResult({ round: lastSettled, bets: roundBets });
        }
      })
      .catch(() => {});
  }, [lastSettled, user]);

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
        <div className="fixed top-14 left-1/2 z-[60] -translate-x-1/2 space-y-2 w-full max-w-[380px] px-4 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-md px-3.5 py-2 text-center text-xs font-bold border animate-row-enter ${
                t.type === 'error'
                  ? 'bg-[#dc2626] border-red-400 text-white'
                  : t.type === 'success'
                  ? 'bg-[#16a34a] border-emerald-400 text-white'
                  : 'bg-[#1c2026] border-[#2e343e] text-white'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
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

      {/* Sharp Toast Notifications */}
      <div className="fixed top-14 left-1/2 z-[60] -translate-x-1/2 space-y-2 w-full max-w-[380px] px-4 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-md px-3.5 py-2 text-center text-xs font-bold border animate-row-enter ${
              t.type === 'error'
                ? 'bg-[#dc2626] border-red-400 text-white'
                : t.type === 'success'
                ? 'bg-[#16a34a] border-emerald-400 text-white'
                : 'bg-[#1c2026] border-[#2e343e] text-white'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Modals */}
      <Suspense fallback={null}>
        {betSelection && (
          <BetModal
            selection={betSelection}
            initialMultiplier={selectedMultiplier}
            onClose={() => setBetSelection(null)}
            onBetPlaced={fetchRoomData}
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
        {settledResult && <ResultModal result={settledResult} onClose={() => setSettledResult(null)} />}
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
