import React, { useState } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';
import { useEscapeClose } from '../utils/useModalDismiss';

const BASE_AMOUNTS = [1, 5, 10, 100, 1000];
const QUICK_MULTS = [1, 5, 10, 20, 50, 100];
const LAST_STAKE_KEY = 'dubaigame_last_stake';

export default function BetModal({ selection, initialMultiplier, onClose, onBetPlaced, onOpenDeposit }) {
  const { activeRoom, rooms, wallet, setWallet, notify, soundEnabled, user } = useApp();
  const [baseAmountInput, setBaseAmountInput] = useState(
    () => localStorage.getItem(LAST_STAKE_KEY) || '10'
  );
  const [multiplierInput, setMultiplierInput] = useState(String(initialMultiplier || 1));
  const [agreed, setAgreed] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEscapeClose(onClose, Boolean(selection));

  if (!selection) return null;

  const baseAmount = Math.max(0, Number(baseAmountInput) || 0);
  const multiplier = Math.max(1, Math.floor(Number(multiplierInput) || 1));
  const availableRupees = Math.floor((wallet?.balance || 0) / 100);

  const headerColor =
    selection.betValue === 'green'
      ? 'bg-[#16a34a]'
      : selection.betValue === 'violet'
      ? 'bg-[#9333ea]'
      : selection.betValue === 'red'
      ? 'bg-[#dc2626]'
      : selection.betValue === 'big'
      ? 'bg-[#ea580c]'
      : selection.betValue === 'small'
      ? 'bg-[#2563eb]'
      : 'bg-[#16a34a]';

  const totalRupees = baseAmount * multiplier;
  const totalPaise = Math.round(totalRupees * 100);
  const currentPeriod = rooms[activeRoom]?.periodId;

  const estMultiplier =
    selection.betType === 'number' ? 8.82 : selection.betValue === 'violet' ? 4.41 : 1.96;

  const needsDeposit = user && wallet && wallet.can_play === false;
  const insufficientBalance = Boolean(user && !needsDeposit && totalPaise > (wallet?.balance || 0));

  const setStake = (val) => {
    const str = String(Math.max(1, Math.floor(Number(val) || 1)));
    setBaseAmountInput(str);
    localStorage.setItem(LAST_STAKE_KEY, str);
  };

  const handlePlaceBet = async () => {
    if (!user) {
      notify('Please sign in first', 'error');
      return;
    }
    if (!agreed) {
      notify('Please agree to the presale rules', 'error');
      return;
    }
    if (baseAmount < 1) {
      notify('Enter a bet amount of at least ₹1', 'error');
      return;
    }

    localStorage.setItem(LAST_STAKE_KEY, String(baseAmount));
    setSubmitting(true);
    try {
      const data = await apiFetch('/api/game/bet', {
        method: 'POST',
        body: JSON.stringify({
          room: activeRoom,
          betType: selection.betType,
          betValue: selection.betValue,
          baseAmountRupees: baseAmount,
          multiplier,
        }),
      });
      setWallet(data.wallet);
      playTone('bet', soundEnabled);
      notify(`Bet placed on ${selection.betValue.toUpperCase()} (${formatRupees(totalPaise)})`, 'success');
      onBetPlaced();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
    >
      <div className="w-full max-w-[430px] overflow-hidden rounded-t-2xl bg-[#1d2353] border-t border-[#323b7a] animate-sheet-up">
        {/* Header */}
        <div className={`${headerColor} px-4 py-3 text-center relative`}>
          <p className="text-xs font-semibold text-white/90">WinGo {activeRoom} • {currentPeriod}</p>
          <p className="mt-0.5 text-base font-extrabold uppercase text-white">
            Select: {selection.betValue}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-lg bg-black/25 p-1 text-white hover:bg-black/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Live Wallet Balance Bar */}
          <div className="flex items-center justify-between rounded-lg bg-[#191f4a] border border-[#323b7a]/60 px-3 py-2 text-xs">
            <span className="text-gray-400">Available Wallet</span>
            <span className="font-extrabold text-emerald-400 tabular-nums">
              {formatRupees(wallet?.balance || 0)}
            </span>
          </div>

          {/* Custom Stake Input + 1/2, 2x, MAX + Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-gray-300">Stake (₹)</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setStake(Math.max(1, Math.floor(baseAmount / 2)))}
                  className="rounded bg-[#191f4a] border border-[#323b7a]/60 px-2 py-1 text-[10px] font-bold text-gray-300 hover:text-white"
                >
                  1/2
                </button>
                <button
                  type="button"
                  onClick={() => setStake(Math.max(1, baseAmount * 2))}
                  className="rounded bg-[#191f4a] border border-[#323b7a]/60 px-2 py-1 text-[10px] font-bold text-gray-300 hover:text-white"
                >
                  2x
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStake(Math.max(1, Math.floor(availableRupees / multiplier)));
                  }}
                  className="rounded bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-400 hover:bg-emerald-500/25"
                >
                  MAX
                </button>
                <div className="flex items-center rounded-lg bg-[#191f4a] border border-[#323b7a] px-2.5 py-1.5">
                  <span className="text-xs font-bold text-emerald-400 mr-1">₹</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={baseAmountInput}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^0-9]/g, '');
                      setBaseAmountInput(cleaned);
                      if (cleaned && Number(cleaned) >= 1) {
                        localStorage.setItem(LAST_STAKE_KEY, cleaned);
                      }
                    }}
                    onBlur={() => {
                      if (!baseAmountInput || Number(baseAmountInput) < 1) setStake(1);
                    }}
                    placeholder="Any"
                    className="w-20 bg-transparent text-right text-sm font-extrabold text-white outline-none tabular-nums"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {BASE_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setStake(amt)}
                  className={`rounded-lg py-1.5 text-xs font-bold tabular-nums transition ${
                    Number(baseAmountInput) === amt ? `${headerColor} text-white` : 'bg-[#191f4a] border border-[#323b7a]/60 text-gray-300'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          {/* Uncapped Quantity / Multiplier */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-300">Quantity</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMultiplierInput(String(Math.max(1, multiplier - 1)))}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#191f4a] border border-[#323b7a]/60 text-white hover:bg-[#252c64]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                value={multiplierInput}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                  setMultiplierInput(cleaned);
                }}
                onBlur={() => {
                  if (!multiplierInput || Number(multiplierInput) < 1) setMultiplierInput('1');
                }}
                className="w-20 rounded-lg bg-[#191f4a] border border-[#323b7a] py-1.5 text-center text-sm font-extrabold text-white outline-none tabular-nums"
              />
              <button
                type="button"
                onClick={() => setMultiplierInput(String(multiplier + 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#191f4a] border border-[#323b7a]/60 text-white hover:bg-[#252c64]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Quick Multiplier Chips */}
          <div className="grid grid-cols-6 gap-1.5">
            {QUICK_MULTS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMultiplierInput(String(m))}
                className={`rounded-lg py-1.5 text-xs font-bold tabular-nums transition ${
                  multiplier === m ? `${headerColor} text-white` : 'bg-[#191f4a] border border-[#323b7a]/60 text-slate-300'
                }`}
              >
                X{m}
              </button>
            ))}
          </div>

          {/* Payout Preview */}
          <div className="flex items-center justify-between rounded-xl bg-[#191f4a] border border-[#323b7a]/60 px-3 py-2.5 text-xs">
            <span className="text-gray-400">Potential Win (~{estMultiplier}x)</span>
            <span className="font-extrabold text-emerald-400 tabular-nums">
              ₹{(totalRupees * estMultiplier).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </span>
          </div>

          {/* Presale agreement */}
          <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span>I agree to the WinGo presale &amp; fair-play rules</span>
          </label>
        </div>

        {/* Bottom Action Bar */}
        {needsDeposit ? (
          <div className="border-t border-[#323b7a] bg-[#1d2353] p-3.5 space-y-2.5 text-center">
            <p className="text-xs font-bold text-amber-300">
              Deposit at least ₹999 to unlock playing &amp; use your ₹10 bonus
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#252c64] border border-[#323b7a] py-2.5 text-xs font-bold text-gray-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeposit?.();
                }}
                className="col-span-2 rounded-xl bg-[#3b82f6] py-2.5 text-xs font-extrabold text-white hover:bg-[#2563eb]"
              >
                Deposit ₹999 to Play
              </button>
            </div>
          </div>
        ) : insufficientBalance ? (
          <div className="border-t border-[#323b7a] bg-[#1d2353] p-3.5 space-y-2 text-center">
            <p className="text-xs font-bold text-red-400">
              Insufficient balance for ₹{totalRupees.toLocaleString('en-IN')} bet
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#252c64] border border-[#323b7a] py-2.5 text-xs font-bold text-gray-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeposit?.();
                }}
                className="col-span-2 rounded-xl bg-[#3b82f6] py-2.5 text-xs font-extrabold text-white hover:bg-[#2563eb]"
              >
                Deposit Funds
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 border-t border-[#323b7a]">
            <button
              type="button"
              onClick={onClose}
              className="bg-[#191f4a] py-3.5 text-sm font-bold text-gray-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceBet}
              className={`col-span-2 ${headerColor} py-3.5 text-sm font-extrabold text-white hover:brightness-110 disabled:opacity-60 tabular-nums`}
            >
              {submitting ? 'Placing...' : `Total amount ₹${totalRupees.toLocaleString('en-IN')}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
