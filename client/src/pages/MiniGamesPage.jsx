import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FcDonate,
  FcIdea,
  FcVip,
} from 'react-icons/fc';
import {
  FaGem,
  FaBomb,
  FaRotate,
  FaGift,
  FaWandMagicSparkles,
  FaArrowLeft,
  FaFire,
  FaRocket,
  FaCoins,
  FaFutbol,
  FaBoxOpen,
  FaCircleDot,
} from 'react-icons/fa6';
import {
  LimboPanel,
  LadderPanel,
  ScratchPanel,
  ChestsPanel,
  MiniRoulettePanel,
} from '../components/MiniGameExtras';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const WHEEL_COLORS = [
  '#16a34a',
  '#f59e0b',
  '#334155',
  '#059669',
  '#9333ea',
  '#ea580c',
  '#0284c7',
  '#e11d48',
];

const DEFAULT_SLICES = [
  { index: 0, label: '₹10', paise: 1000 },
  { index: 1, label: '₹50', paise: 5000 },
  { index: 2, label: 'Try Again', paise: 0 },
  { index: 3, label: '₹20', paise: 2000 },
  { index: 4, label: '₹100', paise: 10000 },
  { index: 5, label: '₹250', paise: 25000 },
  { index: 6, label: '₹150', paise: 15000 },
  { index: 7, label: '₹500', paise: 50000 },
];

const STAKE_PRESETS = [10, 50, 100, 500, 1000];
const MINE_COUNTS = [1, 3, 5, 10];

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeSlice(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export default function MiniGamesPage({
  initialTab = 'spin',
  onOpenAuth,
  onOpenDeposit,
  onBackToWinGo,
}) {
  const { user, wallet, setWallet, notify, soundEnabled } = useApp();
  const [tab, setTab] = useState(initialTab); // 'spin' | 'mines' | 'flip'

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // ==================== LUCKY SPIN STATE ====================
  const [spinInfo, setSpinInfo] = useState(null);
  const [wheelDeg, setWheelDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [lastSpinWin, setLastSpinWin] = useState(null);
  const spinTimerRef = useRef(null);

  const loadSpin = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch('/api/minigames/spin/status');
      setSpinInfo(res.spin);
    } catch {
      // ignore
    }
  }, [user]);

  // ==================== DUBAI MINES STATE ====================
  const [minesStake, setMinesStake] = useState('50');
  const [mineCount, setMineCount] = useState(3);
  const [minesGame, setMinesGame] = useState(null);
  const [minesHistory, setMinesHistory] = useState([]);
  const [minesBusy, setMinesBusy] = useState(false);

  const loadMines = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch('/api/minigames/mines/state');
      setMinesGame(res.activeGame || null);
      setMinesHistory(res.recentGames || []);
    } catch {
      // ignore
    }
  }, [user]);

  // ==================== CARD FLIP STATE ====================
  const [flipStake, setFlipStake] = useState('50');
  const [flipPick, setFlipPick] = useState('red');
  const [flipResult, setFlipResult] = useState(null);
  const [flipBusy, setFlipBusy] = useState(false);
  const [flipHistory, setFlipHistory] = useState([]);

  useEffect(() => {
    loadSpin();
    loadMines();
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, [loadSpin, loadMines]);

  const requireLogin = () => {
    if (!user) {
      onOpenAuth();
      return false;
    }
    return true;
  };

  const handleSpin = async () => {
    if (!requireLogin() || spinning) return;
    setSpinning(true);
    setLastSpinWin(null);
    playTone('click', soundEnabled);

    try {
      const res = await apiFetch('/api/minigames/spin/play', { method: 'POST' });
      const slices = res.spin?.slices || DEFAULT_SLICES;
      const sliceAngle = 360 / slices.length;
      const targetCenter = res.sliceIndex * sliceAngle + sliceAngle / 2;
      // Rotate clockwise so targetCenter aligns under top pointer (0 deg)
      const modCurrent = ((wheelDeg % 360) + 360) % 360;
      const deltaToTarget = (360 - targetCenter - modCurrent + 360) % 360;
      const nextDeg = wheelDeg + 360 * 6 + deltaToTarget;
      setWheelDeg(nextDeg);

      spinTimerRef.current = setTimeout(() => {
        setSpinning(false);
        setWallet(res.wallet);
        setSpinInfo(res.spin);
        setLastSpinWin(res);
        if (res.prizePaise > 0) {
          playTone('win', soundEnabled);
          notify(`Lucky Spin won ${res.prizeLabel}! Credited to your wallet.`, 'success');
        } else {
          playTone('loss', soundEnabled);
          notify('Better luck next spin! Deposit ₹999 for a bonus spin.', 'info');
        }
      }, 3900);
    } catch (err) {
      setSpinning(false);
      notify(err.message, 'error');
    }
  };

  const handleStartMines = async () => {
    if (!requireLogin() || minesBusy) return;
    const numericStake = Number(minesStake);
    if (!Number.isFinite(numericStake) || numericStake < 1) {
      notify('Enter a valid stake of at least ₹1', 'error');
      return;
    }
    setMinesBusy(true);
    try {
      const res = await apiFetch('/api/minigames/mines/start', {
        method: 'POST',
        body: JSON.stringify({ stakeRupees: numericStake, mineCount }),
      });
      setMinesGame(res.game);
      setWallet(res.wallet);
      playTone('bet', soundEnabled);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setMinesBusy(false);
    }
  };

  const handleRevealTile = async (tileIndex) => {
    if (!minesGame || minesGame.status !== 'active' || minesBusy) return;
    if (minesGame.revealed?.includes(tileIndex)) return;
    setMinesBusy(true);
    try {
      const res = await apiFetch('/api/minigames/mines/reveal', {
        method: 'POST',
        body: JSON.stringify({ gameId: minesGame.id, tileIndex }),
      });
      setMinesGame(res.game);
      setWallet(res.wallet);
      if (res.hitMine) {
        playTone('loss', soundEnabled);
        notify('Boom! Hit a mine. Try another board!', 'error');
        loadMines();
      } else if (res.autoCashedOut) {
        playTone('win', soundEnabled);
        notify(`Board cleared! Won ${formatRupees(res.game.payout_paise)}!`, 'success');
        loadMines();
      } else {
        playTone('click', soundEnabled);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setMinesBusy(false);
    }
  };

  const handleCashoutMines = async () => {
    if (!minesGame || minesGame.status !== 'active' || minesBusy) return;
    setMinesBusy(true);
    try {
      const res = await apiFetch('/api/minigames/mines/cashout', {
        method: 'POST',
        body: JSON.stringify({ gameId: minesGame.id }),
      });
      setMinesGame(res.game);
      setWallet(res.wallet);
      playTone('win', soundEnabled);
      notify(`Cashed out ${formatRupees(res.payoutPaise)}!`, 'success');
      loadMines();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setMinesBusy(false);
    }
  };

  const handleFlipCard = async () => {
    if (!requireLogin() || flipBusy) return;
    const numericStake = Number(flipStake);
    if (!Number.isFinite(numericStake) || numericStake < 1) {
      notify('Enter a valid stake of at least ₹1', 'error');
      return;
    }
    setFlipBusy(true);
    playTone('click', soundEnabled);
    try {
      const res = await apiFetch('/api/minigames/flip', {
        method: 'POST',
        body: JSON.stringify({ pick: flipPick, stakeRupees: numericStake }),
      });
      setTimeout(() => {
        setFlipResult(res);
        setWallet(res.wallet);
        setFlipHistory((prev) => [res, ...prev].slice(0, 8));
        setFlipBusy(false);
        if (res.won) {
          playTone('win', soundEnabled);
          notify(`Card ${res.card.rank}${res.card.suit} Won +${formatRupees(res.payoutPaise)}!`, 'success');
        } else {
          playTone('loss', soundEnabled);
        }
      }, 420);
    } catch (err) {
      setFlipBusy(false);
      notify(err.message, 'error');
    }
  };

  const slices = spinInfo?.slices || DEFAULT_SLICES;
  const sliceAngle = 360 / slices.length;
  const needsDeposit = user && wallet && wallet.can_play === false;

  return (
    <div className="space-y-3.5 pb-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between rounded-xl bg-[#1b1d22] border border-[#262930] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          {onBackToWinGo && (
            <button
              type="button"
              onClick={onBackToWinGo}
              className="rounded-lg bg-[#121316] p-1.5 text-gray-300 hover:text-white"
              title="Back to WinGo"
            >
              <FaArrowLeft className="h-3.5 w-3.5" />
            </button>
          )}
          <div>
            <p className="text-xs font-extrabold text-white">Dubai Instant Games</p>
            <p className="text-[10px] text-emerald-400 font-semibold tabular-nums">
              Wallet: {formatRupees(wallet?.balance || 0)}
            </p>
          </div>
        </div>
        {onOpenDeposit && (
          <button
            type="button"
            onClick={user ? onOpenDeposit : onOpenAuth}
            className="rounded-lg bg-[#16a34a] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#15803d]"
          >
            {user ? '+ Deposit' : 'Sign In'}
          </button>
        )}
      </div>

      {/* Mini-Game Switcher Tabs (9 Arcade Games) */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#1b1d22] border border-[#262930] p-1.5">
        {[
          { key: 'spin', label: 'Lucky Spin', Icon: FcVip },
          { key: 'mines', label: 'Dubai Mines', Icon: FcIdea },
          { key: 'flip', label: 'Card Flip', Icon: FcDonate },
          { key: 'limbo', label: 'Limbo', Icon: FaRocket, cls: 'text-amber-400' },
          { key: 'coin', label: 'Coin Ladder', Icon: FaCoins, cls: 'text-amber-300' },
          { key: 'penalty', label: 'Penalty', Icon: FaFutbol, cls: 'text-emerald-400' },
          { key: 'scratch', label: 'Gold Scratch', Icon: FaWandMagicSparkles, cls: 'text-amber-300' },
          { key: 'chests', label: 'Chests', Icon: FaBoxOpen, cls: 'text-orange-400' },
          { key: 'roulette', label: 'Roulette 15s', Icon: FaCircleDot, cls: 'text-rose-400' },
        ].map(({ key, label, Icon, cls }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                playTone('click', soundEnabled);
                setTab(key);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-1.5 text-[11px] font-bold transition ${
                active ? 'bg-[#16a34a] text-white' : 'bg-[#121316]/70 text-gray-300 hover:text-white'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-white' : cls || ''}`} />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== GAME 1: LUCKY SPIN WHEEL ==================== */}
      {tab === 'spin' && (
        <div className="space-y-3.5">
          <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 text-center space-y-4">
            <div className="flex items-center justify-between text-xs">
              <div className="rounded-lg bg-[#121316] border border-[#262930] px-3 py-1.5 text-left">
                <p className="text-[10px] text-gray-400">Daily Free Spin</p>
                <p className="font-extrabold text-emerald-400 tabular-nums">
                  {user ? `${spinInfo?.freeDailyAvailable || 0} Ready` : '1 Daily'}
                </p>
              </div>
              <div className="rounded-lg bg-[#121316] border border-[#262930] px-3 py-1.5 text-right">
                <p className="text-[10px] text-gray-400">Deposit Bonus Spins</p>
                <p className="font-extrabold text-amber-300 tabular-nums">
                  {user ? `${spinInfo?.depositSpinsAvailable || 0} Left` : '+1 per ₹999'}
                </p>
              </div>
            </div>

            {/* Interactive SVG Prize Wheel */}
            <div className="relative mx-auto w-64 h-64 select-none">
              {/* Top Pointer */}
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-r-[12px] border-t-[20px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow" />

              <div
                className="w-full h-full rounded-full border-4 border-amber-400/80 shadow-[0_0_25px_rgba(22,163,74,0.25)] overflow-hidden"
                style={{
                  transform: `rotate(${wheelDeg}deg)`,
                  transition: spinning ? 'transform 3.85s cubic-bezier(0.15, 0.85, 0.2, 1)' : 'none',
                }}
              >
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  {slices.map((s, idx) => {
                    const start = idx * sliceAngle;
                    const end = start + sliceAngle;
                    const mid = start + sliceAngle / 2;
                    const textPos = polarToCartesian(100, 100, 64, mid);
                    return (
                      <g key={s.index}>
                        <path
                          d={describeSlice(100, 100, 100, start, end)}
                          fill={WHEEL_COLORS[idx % WHEEL_COLORS.length]}
                          stroke="#0c0d10"
                          strokeWidth="1.5"
                        />
                        <text
                          x={textPos.x}
                          y={textPos.y}
                          fill="#ffffff"
                          fontSize={s.paise === 0 ? '8.5' : '11'}
                          fontWeight="900"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${mid}, ${textPos.x}, ${textPos.y})`}
                        >
                          {s.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="18" fill="#121316" stroke="#fbbf24" strokeWidth="3" />
                </svg>
              </div>

              <button
                type="button"
                disabled={spinning || (user && (spinInfo?.totalSpinsLeft || 0) <= 0)}
                onClick={handleSpin}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-amber-400 text-[10px] font-black uppercase text-gray-950 shadow-lg hover:bg-amber-300 disabled:opacity-50"
              >
                {spinning ? '...' : 'SPIN'}
              </button>
            </div>

            {lastSpinWin && (
              <div className="rounded-xl bg-[#121316] border border-emerald-500/30 px-3 py-2 text-xs">
                {lastSpinWin.prizePaise > 0 ? (
                  <span className="font-extrabold text-emerald-400">
                    You won {lastSpinWin.prizeLabel}! Added to your wallet.
                  </span>
                ) : (
                  <span className="text-gray-300">No prize this spin — deposit ₹999 for +1 extra spin!</span>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={spinning || (user && (spinInfo?.totalSpinsLeft || 0) <= 0)}
              onClick={handleSpin}
              className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#15803d] disabled:opacity-45 disabled:cursor-not-allowed transition"
            >
              {!user
                ? 'Sign In & Claim Free Daily Spin'
                : spinning
                ? 'Spinning Wheel...'
                : (spinInfo?.totalSpinsLeft || 0) > 0
                ? `Spin Now (${spinInfo.totalSpinsLeft} available)`
                : '0 Spins Left — Deposit ₹999 for +1 Spin'}
            </button>
          </div>

          {user && (spinInfo?.history || []).length > 0 && (
            <div className="rounded-xl bg-[#1b1d22] border border-[#262930] overflow-hidden">
              <div className="px-4 py-2 border-b border-[#262930]">
                <span className="text-xs font-bold text-gray-300">Recent Spin Rewards</span>
              </div>
              <div className="divide-y divide-[#262930] max-h-48 overflow-y-auto no-scrollbar">
                {spinInfo.history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between px-4 py-2 text-xs">
                    <span className="text-gray-300">
                      {h.spin_type === 'free_daily' ? 'Free Daily Spin' : 'Deposit Bonus Spin'}
                    </span>
                    <span className={`font-extrabold tabular-nums ${h.prize_paise > 0 ? 'text-emerald-400' : 'text-gray-500'}`}>
                      {h.prize_paise > 0 ? `+${h.prize_label}` : 'Try Again'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== GAME 2: DUBAI MINES (5x5 GRID) ==================== */}
      {tab === 'mines' && (
        <div className="space-y-3.5">
          <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-3.5 space-y-3">
            {/* Live Multiplier Banner when Active */}
            {minesGame && (
              <div className="flex items-center justify-between rounded-xl bg-[#121316] border border-[#262930] px-3 py-2 text-xs">
                <div>
                  <span className="text-gray-400">Current: </span>
                  <span className="font-black text-emerald-400 tabular-nums">
                    {minesGame.current_multiplier}x
                  </span>
                </div>
                {minesGame.status === 'active' ? (
                  <div>
                    <span className="text-gray-400">Next Diamond: </span>
                    <span className="font-extrabold text-amber-300 tabular-nums">
                      {minesGame.next_multiplier}x
                    </span>
                  </div>
                ) : (
                  <span
                    className={`font-extrabold uppercase ${
                      minesGame.status === 'won' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {minesGame.status === 'won'
                      ? `Won ${formatRupees(minesGame.payout_paise)}`
                      : 'Mine Hit!'}
                  </span>
                )}
              </div>
            )}

            {/* 5x5 Grid */}
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 25 }, (_, idx) => {
                const isRevealed = minesGame?.revealed?.includes(idx);
                const isMine = minesGame?.mines?.includes(idx);
                const gameEnded = minesGame && minesGame.status !== 'active';

                let cellCls =
                  'bg-[#121316] border-[#2a2e38] hover:border-emerald-500/50 text-gray-600';
                let content = <span className="h-2 w-2 rounded-full bg-[#262930]" />;

                if (isMine && gameEnded) {
                  cellCls = 'bg-rose-500/20 border-rose-500/60 text-rose-400 animate-ball-pop';
                  content = <FaBomb className="h-5 w-5" />;
                } else if (isRevealed) {
                  cellCls = 'bg-emerald-500/20 border-emerald-400 text-emerald-300 animate-ball-pop';
                  content = <FaGem className="h-5 w-5" />;
                } else if (gameEnded) {
                  cellCls = 'bg-[#121316]/60 border-[#262930] opacity-55';
                  content = <FaGem className="h-3.5 w-3.5 text-gray-600" />;
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={
                      minesBusy ||
                      !minesGame ||
                      minesGame.status !== 'active' ||
                      isRevealed
                    }
                    onClick={() => handleRevealTile(idx)}
                    className={`aspect-square flex items-center justify-center rounded-xl border transition active:scale-95 ${cellCls}`}
                  >
                    {content}
                  </button>
                );
              })}
            </div>

            {/* Active Cashout OR New Board Controls */}
            {minesGame?.status === 'active' ? (
              <button
                type="button"
                disabled={minesBusy || (minesGame.revealed?.length || 0) === 0}
                onClick={handleCashoutMines}
                className="w-full rounded-xl bg-amber-400 py-3 text-sm font-black text-gray-950 hover:bg-amber-300 disabled:opacity-45 transition tabular-nums"
              >
                {(minesGame.revealed?.length || 0) === 0
                  ? 'Tap any tile to reveal a diamond'
                  : `Cash Out ${formatRupees(minesGame.potential_payout)} (${minesGame.current_multiplier}x)`}
              </button>
            ) : needsDeposit ? (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white hover:bg-[#15803d]"
              >
                Deposit ₹999 to Play Dubai Mines
              </button>
            ) : (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-300">Mines</span>
                  <div className="grid grid-cols-4 gap-1.5 flex-1 max-w-[240px]">
                    {MINE_COUNTS.map((mc) => (
                      <button
                        key={mc}
                        type="button"
                        onClick={() => setMineCount(mc)}
                        className={`rounded-lg py-1.5 text-xs font-bold transition ${
                          mineCount === mc
                            ? 'bg-rose-500 text-white'
                            : 'bg-[#121316] border border-[#262930] text-gray-300'
                        }`}
                      >
                        {mc}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-300">Stake (₹)</span>
                    <div className="flex items-center gap-1.5 rounded-lg bg-[#121316] border border-[#262930] px-2.5 py-1">
                      <span className="text-xs font-bold text-emerald-400">₹</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={minesStake}
                        onChange={(e) => setMinesStake(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-20 bg-transparent text-right text-sm font-extrabold text-white outline-none tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {STAKE_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setMinesStake(String(p))}
                        className={`rounded-lg py-1 text-[11px] font-bold tabular-nums ${
                          Number(minesStake) === p
                            ? 'bg-[#16a34a] text-white'
                            : 'bg-[#121316] text-gray-300'
                        }`}
                      >
                        ₹{p}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={minesBusy}
                  onClick={handleStartMines}
                  className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#15803d] disabled:opacity-50 transition"
                >
                  {minesBusy ? 'Starting...' : `Start Mines • ₹${Number(minesStake || 0)}`}
                </button>
              </div>
            )}
          </div>

          {minesHistory.length > 0 && (
            <div className="rounded-xl bg-[#1b1d22] border border-[#262930] overflow-hidden">
              <div className="px-4 py-2 border-b border-[#262930]">
                <span className="text-xs font-bold text-gray-300">Recent Mines Games</span>
              </div>
              <div className="divide-y divide-[#262930] max-h-40 overflow-y-auto no-scrollbar">
                {minesHistory.map((g) => (
                  <div key={g.id} className="flex items-center justify-between px-4 py-2 text-xs">
                    <span className="text-gray-300">
                      {g.mine_count} Mines • Stake {formatRupees(g.stake_paise)}
                    </span>
                    <span className={`font-extrabold tabular-nums ${g.status === 'won' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {g.status === 'won' ? `+${formatRupees(g.payout_paise)}` : `-${formatRupees(g.stake_paise)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== GAME 3: FAST CARD FLIP ==================== */}
      {tab === 'flip' && (
        <div className="space-y-3.5">
          <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 space-y-4">
            {/* Playing Card Stage */}
            <div className="flex flex-col items-center justify-center py-2">
              <div
                className={`flex h-40 w-28 flex-col items-center justify-center rounded-2xl border-2 shadow-xl transition-transform duration-300 ${
                  flipBusy
                    ? 'scale-95 rotate-6 bg-[#121316] border-amber-400/60'
                    : flipResult?.card
                    ? 'bg-white border-gray-200 animate-ball-pop'
                    : 'bg-gradient-to-br from-[#1b2d24] to-[#121316] border-emerald-500/40'
                }`}
              >
                {flipBusy ? (
                  <FaRotate className="h-8 w-8 animate-spin text-amber-400" />
                ) : flipResult?.card ? (
                  <div
                    className={`text-center ${
                      flipResult.card.color === 'red' ? 'text-red-600' : 'text-gray-900'
                    }`}
                  >
                    <p className="text-3xl font-black leading-none">{flipResult.card.rank}</p>
                    <p className="mt-1 text-4xl leading-none">{flipResult.card.suit}</p>
                  </div>
                ) : (
                  <div className="text-center px-2">
                    <FaWandMagicSparkles className="mx-auto h-7 w-7 text-emerald-400" />
                    <p className="mt-2 text-[10px] font-black uppercase tracking-wider text-gray-300">
                      Dubai Flip
                    </p>
                  </div>
                )}
              </div>

              {flipResult && !flipBusy && (
                <p
                  className={`mt-2.5 text-xs font-extrabold ${
                    flipResult.won ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {flipResult.won
                    ? `Matched! Won +${formatRupees(flipResult.payoutPaise)} (${flipResult.multiplier}x)`
                    : `Card ${flipResult.card.rank}${flipResult.card.suit} — Better luck next flip`}
                </p>
              )}
            </div>

            {/* Pick Selection */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setFlipPick('red')}
                className={`rounded-xl py-2.5 border text-center transition ${
                  flipPick === 'red'
                    ? 'bg-red-600 border-red-400 text-white'
                    : 'bg-[#121316] border-[#262930] text-red-400'
                }`}
              >
                <p className="text-xs font-black">RED ♥♦</p>
                <p className="text-[10px] opacity-85">1.96x</p>
              </button>
              <button
                type="button"
                onClick={() => setFlipPick('black')}
                className={`rounded-xl py-2.5 border text-center transition ${
                  flipPick === 'black'
                    ? 'bg-slate-700 border-slate-400 text-white'
                    : 'bg-[#121316] border-[#262930] text-gray-200'
                }`}
              >
                <p className="text-xs font-black">BLACK ♠♣</p>
                <p className="text-[10px] opacity-85">1.96x</p>
              </button>
              <button
                type="button"
                onClick={() => setFlipPick('ace')}
                className={`rounded-xl py-2.5 border text-center transition ${
                  flipPick === 'ace'
                    ? 'bg-amber-400 border-amber-300 text-gray-950'
                    : 'bg-[#121316] border-[#262930] text-amber-300'
                }`}
              >
                <p className="text-xs font-black">ANY ACE</p>
                <p className="text-[10px] opacity-85">5.50x</p>
              </button>
            </div>

            {/* Stake Controls */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-300">Stake (₹)</span>
                <div className="flex items-center gap-1.5 rounded-lg bg-[#121316] border border-[#262930] px-2.5 py-1">
                  <span className="text-xs font-bold text-emerald-400">₹</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={flipStake}
                    onChange={(e) => setFlipStake(e.target.value.replace(/[^0-9]/g, ''))}
                    className="w-20 bg-transparent text-right text-sm font-extrabold text-white outline-none tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {STAKE_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setFlipStake(String(p))}
                    className={`rounded-lg py-1 text-[11px] font-bold tabular-nums ${
                      Number(flipStake) === p
                        ? 'bg-[#16a34a] text-white'
                        : 'bg-[#121316] text-gray-300'
                    }`}
                  >
                    ₹{p}
                  </button>
                ))}
              </div>
            </div>

            {needsDeposit ? (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white hover:bg-[#15803d]"
              >
                Deposit ₹999 to Play Card Flip
              </button>
            ) : (
              <button
                type="button"
                disabled={flipBusy}
                onClick={handleFlipCard}
                className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#15803d] disabled:opacity-50 transition"
              >
                {flipBusy ? 'Flipping...' : `Flip Card • ₹${Number(flipStake || 0)}`}
              </button>
            )}
          </div>

          {flipHistory.length > 0 && (
            <div className="rounded-xl bg-[#1b1d22] border border-[#262930] overflow-hidden">
              <div className="px-4 py-2 border-b border-[#262930]">
                <span className="text-xs font-bold text-gray-300">Session Flips</span>
              </div>
              <div className="divide-y divide-[#262930]">
                {flipHistory.map((f, i) => (
                  <div key={i} className="flex items-center justify-between px-4 py-2 text-xs">
                    <span className="text-gray-300">
                      Pick: <strong className="uppercase">{f.pick}</strong> • Card {f.card.rank}{f.card.suit}
                    </span>
                    <span className={`font-extrabold tabular-nums ${f.won ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {f.won ? `+${formatRupees(f.payoutPaise)}` : `-${formatRupees(f.stakePaise)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'limbo' && (
        <LimboPanel needsDeposit={needsDeposit} onOpenDeposit={onOpenDeposit} onOpenAuth={onOpenAuth} />
      )}
      {tab === 'coin' && (
        <LadderPanel gameType="coin" needsDeposit={needsDeposit} onOpenDeposit={onOpenDeposit} onOpenAuth={onOpenAuth} />
      )}
      {tab === 'penalty' && (
        <LadderPanel gameType="penalty" needsDeposit={needsDeposit} onOpenDeposit={onOpenDeposit} onOpenAuth={onOpenAuth} />
      )}
      {tab === 'scratch' && (
        <ScratchPanel needsDeposit={needsDeposit} onOpenDeposit={onOpenDeposit} onOpenAuth={onOpenAuth} />
      )}
      {tab === 'chests' && (
        <ChestsPanel needsDeposit={needsDeposit} onOpenDeposit={onOpenDeposit} onOpenAuth={onOpenAuth} />
      )}
      {tab === 'roulette' && (
        <MiniRoulettePanel needsDeposit={needsDeposit} onOpenDeposit={onOpenDeposit} onOpenAuth={onOpenAuth} />
      )}

      {/* Tip Banner */}
      <div className="flex items-center gap-2 rounded-xl bg-[#1b1d22] border border-[#262930] px-3.5 py-2.5 text-[11px] text-gray-400">
        <FaFire className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        <span>All Mini-Game bets count toward VIP Rebates, Turnover &amp; 5% Referral Commissions.</span>
      </div>
    </div>
  );
}
