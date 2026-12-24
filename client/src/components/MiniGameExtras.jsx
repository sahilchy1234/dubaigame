import React, { useCallback, useEffect, useState } from 'react';
import {
  FaCoins,
  FaFutbol,
  FaCrown,
  FaGem,
  FaStar,
  FaTrophy,
  FaBoxOpen,
  FaRocket,
  FaWandMagicSparkles,
  FaCheck,
} from 'react-icons/fa6';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const STAKE_PRESETS = [10, 50, 100, 500, 1000];

function StakeBar({ stake, setStake, presets = STAKE_PRESETS }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-gray-300">Stake (₹)</span>
        <div className="flex items-center gap-1.5 rounded-lg bg-[#121316] border border-[#262930] px-2.5 py-1">
          <span className="text-xs font-bold text-emerald-400">₹</span>
          <input
            type="text"
            inputMode="numeric"
            value={stake}
            onChange={(e) => setStake(e.target.value.replace(/[^0-9]/g, ''))}
            className="w-20 bg-transparent text-right text-sm font-extrabold text-white outline-none tabular-nums"
          />
        </div>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setStake(String(p))}
            className={`rounded-lg py-1 text-[11px] font-bold tabular-nums ${
              Number(stake) === p ? 'bg-[#16a34a] text-white' : 'bg-[#121316] text-gray-300'
            }`}
          >
            ₹{p}
          </button>
        ))}
      </div>
    </div>
  );
}

// ==================== 1. DUBAI LIMBO ====================
export function LimboPanel({ needsDeposit, onOpenDeposit, onOpenAuth }) {
  const { user, setWallet, notify, soundEnabled } = useApp();
  const [stake, setStake] = useState('50');
  const [target, setTarget] = useState('2.00');
  const [busy, setBusy] = useState(false);
  const [lastRoll, setLastRoll] = useState(null);
  const [history, setHistory] = useState([]);

  const numericTarget = Math.min(100, Math.max(1.1, Number(target) || 2));
  const winChance = Math.min(88.18, Math.max(0.97, 97 / numericTarget)).toFixed(2);

  const handleRoll = async () => {
    if (!user) return onOpenAuth();
    const numericStake = Number(stake);
    if (!Number.isFinite(numericStake) || numericStake < 1) {
      notify('Enter a stake of at least ₹1', 'error');
      return;
    }
    setBusy(true);
    playTone('click', soundEnabled);
    try {
      const res = await apiFetch('/api/minigames/limbo', {
        method: 'POST',
        body: JSON.stringify({ stakeRupees: numericStake, targetMultiplier: numericTarget }),
      });
      setLastRoll(res);
      setHistory((prev) => [res, ...prev].slice(0, 10));
      setWallet(res.wallet);
      if (res.won) {
        playTone('win', soundEnabled);
        notify(`Rolled ${res.rolled}x! Won +${formatRupees(res.payoutPaise)}`, 'success');
      } else {
        playTone('loss', soundEnabled);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 space-y-4">
        <div className="rounded-xl bg-[#121316] border border-[#262930] py-6 text-center">
          <FaRocket className="mx-auto h-6 w-6 text-amber-400 mb-1" />
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Rolled Multiplier</p>
          <p
            className={`mt-1 text-4xl font-black tabular-nums ${
              !lastRoll
                ? 'text-white'
                : lastRoll.won
                ? 'text-emerald-400 animate-ball-pop'
                : 'text-rose-400'
            }`}
          >
            {lastRoll ? `${lastRoll.rolled.toFixed(2)}x` : `${numericTarget.toFixed(2)}x`}
          </p>
          {lastRoll && (
            <p className={`mt-1 text-xs font-bold ${lastRoll.won ? 'text-emerald-400' : 'text-rose-400'}`}>
              {lastRoll.won ? `Won +${formatRupees(lastRoll.payoutPaise)}` : `Needed ${lastRoll.targetMultiplier}x+`}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-gray-300">Target Multiplier</span>
            <span className="font-bold text-emerald-400 tabular-nums">Win Chance: {winChance}%</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="1.1"
              max="50"
              step="0.1"
              value={Math.min(50, numericTarget)}
              onChange={(e) => setTarget(e.target.value)}
              className="flex-1 accent-emerald-500 cursor-pointer"
            />
            <div className="flex items-center rounded-lg bg-[#121316] border border-[#262930] px-2.5 py-1">
              <input
                type="number"
                min="1.1"
                max="100"
                step="0.1"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-16 bg-transparent text-right text-sm font-extrabold text-amber-300 outline-none tabular-nums"
              />
              <span className="text-xs font-bold text-gray-400 ml-0.5">x</span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[1.5, 2, 5, 10, 25].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTarget(String(m))}
                className={`rounded-lg py-1 text-[11px] font-bold tabular-nums ${
                  Number(target) === m ? 'bg-amber-400 text-gray-950' : 'bg-[#121316] text-gray-300'
                }`}
              >
                {m}x
              </button>
            ))}
          </div>
        </div>

        <StakeBar stake={stake} setStake={setStake} />

        {needsDeposit ? (
          <button
            type="button"
            onClick={onOpenDeposit}
            className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white"
          >
            Deposit ₹999 to Play Dubai Limbo
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleRoll}
            className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase tracking-wide text-white hover:bg-[#15803d] disabled:opacity-50"
          >
            {busy ? 'Rolling...' : `Roll Target ${numericTarget.toFixed(2)}x • ₹${Number(stake || 0)}`}
          </button>
        )}
      </div>

      {history.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {history.map((h, i) => (
            <span
              key={i}
              className={`rounded-lg px-2 py-1 text-[11px] font-extrabold tabular-nums ${
                h.won ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {h.rolled.toFixed(2)}x
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== 2 & 3. COIN STREAK LADDER & PENALTY SHOOTOUT ====================
export function LadderPanel({ gameType = 'coin', needsDeposit, onOpenDeposit, onOpenAuth }) {
  const { user, setWallet, notify, soundEnabled } = useApp();
  const [stake, setStake] = useState('50');
  const [game, setGame] = useState(null);
  const [recent, setRecent] = useState([]);
  const [busy, setBusy] = useState(false);
  const [lastOutcome, setLastOutcome] = useState(null);

  const isPenalty = gameType === 'penalty';
  const steps = isPenalty ? [1.9, 3.6, 6.8, 12] : [1.95, 3.8, 7.4, 14.5, 28, 55];

  const loadState = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch(`/api/minigames/ladder/state?type=${gameType}`);
      setGame(res.activeGame || null);
      setRecent(res.recentGames || []);
    } catch {
      // ignore
    }
  }, [user, gameType]);

  useEffect(() => {
    setLastOutcome(null);
    loadState();
  }, [loadState]);

  const handlePlay = async (pick) => {
    if (!user) return onOpenAuth();
    const numericStake = Number(stake);
    if (!game?.status || game.status !== 'active') {
      if (!Number.isFinite(numericStake) || numericStake < 1) {
        notify('Minimum stake is ₹1', 'error');
        return;
      }
    }

    setBusy(true);
    try {
      const res = await apiFetch('/api/minigames/ladder/play', {
        method: 'POST',
        body: JSON.stringify({
          gameType,
          pick,
          stakeRupees: game?.status === 'active' ? undefined : numericStake,
        }),
      });
      setGame(res.game);
      setWallet(res.wallet);
      setLastOutcome(res);
      if (res.autoCashedOut) {
        playTone('win', soundEnabled);
        notify(`Max Streak Cleared! Won +${formatRupees(res.game.payout_paise)}`, 'success');
        loadState();
      } else if (res.wonStep) {
        playTone('win', soundEnabled);
      } else {
        playTone('loss', soundEnabled);
        notify(isPenalty ? 'Keeper saved it!' : `Landed ${res.outcome.toUpperCase()} — streak ended.`, 'error');
        loadState();
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCashout = async () => {
    if (!game || game.status !== 'active' || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/minigames/ladder/cashout', {
        method: 'POST',
        body: JSON.stringify({ gameId: game.id }),
      });
      setGame(res.game);
      setWallet(res.wallet);
      playTone('win', soundEnabled);
      notify(`Collected +${formatRupees(res.payoutPaise)}!`, 'success');
      loadState();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const isActive = game?.status === 'active';
  const curStep = isActive ? game.step : 0;

  return (
    <div className="space-y-3.5">
      <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 space-y-4">
        {/* Multiplier Step Ladder */}
        <div className={`grid ${isPenalty ? 'grid-cols-4' : 'grid-cols-6'} gap-1.5 text-center`}>
          {steps.map((m, idx) => {
            const done = isActive && idx < curStep;
            const current = isActive && idx === curStep;
            return (
              <div
                key={m}
                className={`rounded-lg py-2 px-1 border text-[11px] font-black tabular-nums ${
                  done
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : current
                    ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                    : 'bg-[#121316] border-[#262930] text-gray-400'
                }`}
              >
                {m}x
              </div>
            );
          })}
        </div>

        {/* Visual Arena Stage */}
        <div className="rounded-xl bg-[#121316] border border-[#262930] py-5 text-center space-y-1.5">
          {isPenalty ? (
            <FaFutbol className={`mx-auto h-10 w-10 ${busy ? 'animate-spin text-amber-400' : 'text-emerald-400'}`} />
          ) : (
            <FaCoins className={`mx-auto h-10 w-10 ${busy ? 'animate-bounce text-amber-400' : 'text-amber-300'}`} />
          )}

          {isActive ? (
            <>
              <p className="text-sm font-black text-emerald-400 tabular-nums">
                Step {game.step} • Current Payout: {formatRupees(game.potential_payout)} ({game.current_multiplier}x)
              </p>
              <p className="text-[11px] text-gray-400">
                Collect now or risk it for {game.next_multiplier}x!
              </p>
            </>
          ) : lastOutcome && game?.status === 'lost' ? (
            <p className="text-xs font-bold text-rose-400">
              {isPenalty ? `Keeper dove ${lastOutcome.outcome}! Round lost.` : `Coin landed ${lastOutcome.outcome.toUpperCase()}. Try again!`}
            </p>
          ) : game?.status === 'won' ? (
            <p className="text-xs font-extrabold text-emerald-400">
              Won +{formatRupees(game.payout_paise)} ({game.current_multiplier}x)!
            </p>
          ) : (
            <p className="text-xs text-gray-400">
              {isPenalty
                ? 'Choose Left, Center, or Right to beat the keeper!'
                : 'Flip Heads or Tails & climb up to 55x!'}
            </p>
          )}
        </div>

        {!isActive && <StakeBar stake={stake} setStake={setStake} />}

        {needsDeposit && !isActive ? (
          <button
            type="button"
            onClick={onOpenDeposit}
            className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white"
          >
            Deposit ₹999 to Play {isPenalty ? 'Penalty Shootout' : 'Coin Ladder'}
          </button>
        ) : (
          <div className="space-y-2">
            <div className={`grid ${isPenalty ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
              {(isPenalty ? ['left', 'center', 'right'] : ['heads', 'tails']).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  disabled={busy}
                  onClick={() => handlePlay(choice)}
                  className="rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase text-white hover:bg-[#15803d] disabled:opacity-50 transition"
                >
                  {isActive ? `Double: ${choice}` : `${choice} • ₹${Number(stake || 0)}`}
                </button>
              ))}
            </div>

            {isActive && (
              <button
                type="button"
                disabled={busy}
                onClick={handleCashout}
                className="w-full rounded-xl bg-amber-400 py-3 text-xs font-black uppercase text-gray-950 hover:bg-amber-300 transition tabular-nums"
              >
                Cash Out {formatRupees(game.potential_payout)}
              </button>
            )}
          </div>
        )}
      </div>

      {recent.length > 0 && (
        <div className="rounded-xl bg-[#1b1d22] border border-[#262930] divide-y divide-[#262930]">
          {recent.slice(0, 5).map((r) => (
            <div key={r.id} className="flex items-center justify-between px-4 py-2 text-xs">
              <span className="text-gray-300">
                Step {r.step} • Stake {formatRupees(r.stake_paise)}
              </span>
              <span className={`font-extrabold tabular-nums ${r.status === 'won' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {r.status === 'won' ? `+${formatRupees(r.payout_paise)}` : `-${formatRupees(r.stake_paise)}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== 4. DUBAI GOLD SCRATCH CARD ====================
const SCRATCH_ICONS = {
  coin: { Icon: FaCoins, color: 'text-amber-300', label: '1.5x' },
  star: { Icon: FaStar, color: 'text-sky-400', label: '2x' },
  gem: { Icon: FaGem, color: 'text-emerald-400', label: '3x' },
  crown: { Icon: FaCrown, color: 'text-purple-400', label: '5x' },
  trophy: { Icon: FaTrophy, color: 'text-orange-400', label: '10x' },
  diamond7: { Icon: FaWandMagicSparkles, color: 'text-rose-400', label: '50x' },
};

export function ScratchPanel({ needsDeposit, onOpenDeposit, onOpenAuth }) {
  const { user, setWallet, notify, soundEnabled } = useApp();
  const [price, setPrice] = useState(50);
  const [card, setCard] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadState = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch('/api/minigames/scratch/state');
      setCard(res.activeCard || null);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const handleBuy = async () => {
    if (!user) return onOpenAuth();
    setBusy(true);
    try {
      const res = await apiFetch('/api/minigames/scratch/buy', {
        method: 'POST',
        body: JSON.stringify({ stakeRupees: price }),
      });
      setCard(res.card);
      setWallet(res.wallet);
      playTone('bet', soundEnabled);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReveal = async (panelIndex, revealAll = false) => {
    if (!card || card.status !== 'active' || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/minigames/scratch/reveal', {
        method: 'POST',
        body: JSON.stringify({ cardId: card.id, panelIndex, revealAll }),
      });
      setCard(res.card);
      setWallet(res.wallet);
      if (res.card.status === 'claimed') {
        if (res.card.payout_paise > 0) {
          playTone('win', soundEnabled);
          notify(`3 Match! Won +${formatRupees(res.card.payout_paise)} (${res.card.win_multiplier}x)`, 'success');
        } else {
          playTone('loss', soundEnabled);
        }
      } else {
        playTone('click', soundEnabled);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 space-y-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-extrabold text-amber-300">Match 3 Symbols to Win up to 50x</span>
        {card && <span className="text-gray-400 tabular-nums">Card: {formatRupees(card.stake_paise)}</span>}
      </div>

      {/* 6 Gold Foil Scratch Panels */}
      <div className="grid grid-cols-3 gap-2.5">
        {Array.from({ length: 6 }, (_, i) => {
          const symKey = card?.panels?.[i];
          const sym = symKey ? SCRATCH_ICONS[symKey] : null;
          const Icon = sym?.Icon;
          return (
            <button
              key={i}
              type="button"
              disabled={!card || card.status !== 'active' || Boolean(symKey) || busy}
              onClick={() => handleReveal(i, false)}
              className={`h-24 flex flex-col items-center justify-center rounded-xl border transition ${
                sym
                  ? 'bg-[#121316] border-emerald-500/40 animate-ball-pop'
                  : card
                  ? 'bg-gradient-to-br from-amber-500/80 to-amber-700/80 border-amber-300/60 text-gray-950 hover:brightness-110 active:scale-95'
                  : 'bg-[#121316] border-[#262930] text-gray-600'
              }`}
            >
              {sym && Icon ? (
                <>
                  <Icon className={`h-7 w-7 ${sym.color}`} />
                  <span className="mt-1 text-xs font-black text-white">{sym.label}</span>
                </>
              ) : (
                <span className="text-[11px] font-black uppercase tracking-wider">
                  {card ? 'SCRATCH' : 'GOLD'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {card?.status === 'claimed' && (
        <div className="rounded-xl bg-[#121316] border border-[#262930] py-2.5 text-center text-xs font-extrabold">
          {card.payout_paise > 0 ? (
            <span className="text-emerald-400">
              Matched 3! Won +{formatRupees(card.payout_paise)} ({card.win_multiplier}x)
            </span>
          ) : (
            <span className="text-rose-400">No 3-of-a-kind match. Try another card!</span>
          )}
        </div>
      )}

      {card?.status === 'active' ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => handleReveal(0, true)}
          className="w-full rounded-xl bg-amber-400 py-3 text-xs font-black uppercase text-gray-950 hover:bg-amber-300"
        >
          Scratch All Panels
        </button>
      ) : needsDeposit ? (
        <button
          type="button"
          onClick={onOpenDeposit}
          className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white"
        >
          Deposit ₹999 to Buy Scratch Cards
        </button>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-4 gap-2">
            {[20, 50, 100, 200].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPrice(p)}
                className={`rounded-lg py-2 text-xs font-bold tabular-nums ${
                  price === p ? 'bg-amber-400 text-gray-950' : 'bg-[#121316] text-gray-300'
                }`}
              >
                ₹{p}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleBuy}
            className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-black uppercase text-white hover:bg-[#15803d]"
          >
            {busy ? 'Issuing Card...' : `Buy Gold Scratch Card • ₹${price}`}
          </button>
        </div>
      )}
    </div>
  );
}

// ==================== 5. MYSTERY TREASURE CHESTS ====================
export function ChestsPanel({ needsDeposit, onOpenDeposit, onOpenAuth }) {
  const { user, setWallet, notify, soundEnabled } = useApp();
  const [stake, setStake] = useState('50');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const handleOpenChest = async (idx) => {
    if (!user) return onOpenAuth();
    if (needsDeposit) return onOpenDeposit();
    const numericStake = Number(stake);
    if (!Number.isFinite(numericStake) || numericStake < 1) {
      notify('Enter a stake of at least ₹1', 'error');
      return;
    }
    setBusy(true);
    playTone('click', soundEnabled);
    try {
      const res = await apiFetch('/api/minigames/chests', {
        method: 'POST',
        body: JSON.stringify({ stakeRupees: numericStake, chosenIndex: idx }),
      });
      setTimeout(() => {
        setResult(res);
        setWallet(res.wallet);
        setBusy(false);
        if (res.won) {
          playTone('win', soundEnabled);
          notify(`Chest #${idx + 1}: ${res.multiplier}x (+${formatRupees(res.payoutPaise)})`, 'success');
        } else {
          playTone('loss', soundEnabled);
          notify(`Chest #${idx + 1} was empty (0x)!`, 'info');
        }
      }, 320);
    } catch (err) {
      setBusy(false);
      notify(err.message, 'error');
    }
  };

  return (
    <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 space-y-4">
      <div className="text-center">
        <p className="text-xs font-extrabold text-amber-300">Pick 1 of 4 Mystery Chests</p>
        <p className="text-[11px] text-gray-400">Multipliers inside: 0x • 0.5x • 1.4x • 8x Jackpot</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((idx) => {
          const mult = result?.chests?.[idx];
          const isChosen = result?.chosenIndex === idx;
          return (
            <button
              key={idx}
              type="button"
              disabled={busy}
              onClick={() => handleOpenChest(idx)}
              className={`flex flex-col items-center justify-center rounded-2xl border py-5 transition active:scale-95 ${
                busy
                  ? 'animate-pulse bg-[#121316] border-amber-400/50'
                  : isChosen && result?.won
                  ? 'bg-emerald-500/20 border-emerald-400'
                  : isChosen
                  ? 'bg-rose-500/15 border-rose-500/50'
                  : 'bg-[#121316] border-[#2a2e38] hover:border-amber-400/60'
              }`}
            >
              <FaBoxOpen
                className={`h-9 w-9 ${
                  isChosen && result?.won
                    ? 'text-emerald-400 animate-trophy-bounce'
                    : isChosen
                    ? 'text-rose-400'
                    : 'text-amber-400'
                }`}
              />
              <span className="mt-2 text-xs font-black text-white">
                {result ? `${mult}x` : `Chest #${idx + 1}`}
              </span>
              {isChosen && (
                <span className="mt-0.5 text-[10px] font-bold text-amber-300">Your Pick</span>
              )}
            </button>
          );
        })}
      </div>

      <StakeBar stake={stake} setStake={setStake} />

      {needsDeposit && (
        <button
          type="button"
          onClick={onOpenDeposit}
          className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white"
        >
          Deposit ₹999 to Open Chests
        </button>
      )}
    </div>
  );
}

// ==================== 6. MINI ROULETTE (15s LIVE ROUNDS) ====================
export function MiniRoulettePanel({ needsDeposit, onOpenDeposit, onOpenAuth }) {
  const { user, roulette, lastRouletteSettled, setWallet, notify, soundEnabled } = useApp();
  const [stake, setStake] = useState('50');
  const [history, setHistory] = useState([]);
  const [myBets, setMyBets] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadState = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch('/api/minigames/roulette/state');
      setHistory(res.history || []);
      setMyBets(res.myBets || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  useEffect(() => {
    if (!lastRouletteSettled) return;
    loadState();
    if (user && lastRouletteSettled.affectedUserIds?.some((id) => Number(id) === Number(user.id))) {
      notify(
        `Mini Roulette #${lastRouletteSettled.winning_slot} (${lastRouletteSettled.color.toUpperCase()}) settled!`,
        'info'
      );
    }
  }, [lastRouletteSettled, user, loadState, notify]);

  const remaining = roulette?.remaining ?? 15;
  const isLocked = roulette?.status === 'locked' || remaining <= 3;

  const placeBet = async (betValue) => {
    if (!user) return onOpenAuth();
    const numericStake = Number(stake);
    if (!Number.isFinite(numericStake) || numericStake < 1) {
      notify('Minimum stake is ₹1', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch('/api/minigames/roulette/bet', {
        method: 'POST',
        body: JSON.stringify({ betValue, stakeRupees: numericStake }),
      });
      setWallet(res.wallet);
      playTone('bet', soundEnabled);
      notify(`Bet ₹${numericStake} on ${betValue.toUpperCase()}`, 'success');
      loadState();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="rounded-2xl bg-[#1b1d22] border border-[#262930] p-4 space-y-3.5">
        {/* Live 15s Timer Bar */}
        <div className="flex items-center justify-between rounded-xl bg-[#121316] border border-[#262930] px-3.5 py-2.5">
          <div>
            <p className="text-[10px] font-bold uppercase text-gray-400">Mini Roulette • 15s</p>
            <p className="font-mono text-xs font-bold text-white tabular-nums">
              {roulette?.periodId || 'Syncing...'}
            </p>
          </div>
          <div className="text-right">
            <span
              className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                isLocked ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'
              }`}
            >
              {isLocked ? 'Drawing' : 'Open'}
            </span>
            <p className={`mt-0.5 font-mono text-xl font-black tabular-nums ${isLocked ? 'text-rose-400' : 'text-white'}`}>
              00:{String(remaining).padStart(2, '0')}
            </p>
          </div>
        </div>

        {/* Recent 0-14 Slots Ribbon */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {history.slice(0, 12).map((h) => (
            <span
              key={h.id}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black text-white ${
                h.color === 'gold'
                  ? 'bg-amber-400 text-gray-950'
                  : h.color === 'red'
                  ? 'bg-[#dc2626]'
                  : 'bg-[#334155]'
              }`}
            >
              {h.winning_slot}
            </span>
          ))}
        </div>

        <StakeBar stake={stake} setStake={setStake} />

        {/* Betting Chips */}
        {needsDeposit ? (
          <button
            type="button"
            onClick={onOpenDeposit}
            className="w-full rounded-xl bg-[#16a34a] py-3 text-xs font-extrabold text-white"
          >
            Deposit ₹999 to Play Mini Roulette
          </button>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy || isLocked}
                onClick={() => placeBet('red')}
                className="rounded-xl bg-[#dc2626] py-2.5 text-xs font-black text-white hover:bg-[#b91c1c] disabled:opacity-45"
              >
                RED (1.96x)
              </button>
              <button
                type="button"
                disabled={busy || isLocked}
                onClick={() => placeBet('black')}
                className="rounded-xl bg-[#334155] py-2.5 text-xs font-black text-white hover:bg-[#475569] disabled:opacity-45"
              >
                BLACK (1.96x)
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy || isLocked}
                onClick={() => placeBet('odd')}
                className="rounded-xl bg-[#121316] border border-[#2a2e38] py-2 text-xs font-bold text-gray-200 hover:border-emerald-500/50 disabled:opacity-45"
              >
                ODD 1.96x
              </button>
              <button
                type="button"
                disabled={busy || isLocked}
                onClick={() => placeBet('zero')}
                className="rounded-xl bg-amber-400 py-2 text-xs font-black text-gray-950 hover:bg-amber-300 disabled:opacity-45"
              >
                ZERO (14x)
              </button>
              <button
                type="button"
                disabled={busy || isLocked}
                onClick={() => placeBet('even')}
                className="rounded-xl bg-[#121316] border border-[#2a2e38] py-2 text-xs font-bold text-gray-200 hover:border-emerald-500/50 disabled:opacity-45"
              >
                EVEN 1.96x
              </button>
            </div>
          </div>
        )}
      </div>

      {myBets.length > 0 && (
        <div className="rounded-xl bg-[#1b1d22] border border-[#262930] overflow-hidden">
          <div className="px-4 py-2 border-b border-[#262930]">
            <span className="text-xs font-bold text-gray-300">My Roulette Bets</span>
          </div>
          <div className="divide-y divide-[#262930] max-h-48 overflow-y-auto no-scrollbar">
            {myBets.map((b) => (
              <div key={b.id} className="flex items-center justify-between px-4 py-2 text-xs">
                <div>
                  <span className="font-bold uppercase text-white">{b.bet_value}</span>
                  <span className="ml-2 font-mono text-[10px] text-gray-400">{b.period_id.slice(-5)}</span>
                  {b.winning_slot !== null && b.winning_slot !== undefined && (
                    <span className="ml-2 text-[10px] text-gray-400">• Slot #{b.winning_slot}</span>
                  )}
                </div>
                {b.status === 'pending' ? (
                  <span className="text-[10px] font-bold uppercase text-amber-300">Pending</span>
                ) : (
                  <span className={`font-extrabold tabular-nums ${b.status === 'won' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {b.status === 'won' ? `+${formatRupees(b.payout_paise)}` : `-${formatRupees(b.amount_paise)}`}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
