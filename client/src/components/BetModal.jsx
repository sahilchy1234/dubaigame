import React, { useState } from 'react';
import { X, Minus, Plus } from 'lucide-react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const BASE_AMOUNTS = [1, 5, 10, 100, 1000];
const QUICK_MULTS = [1, 5, 10, 20, 50, 100];

export default function BetModal({ selection, initialMultiplier, onClose, onBetPlaced, onOpenDeposit }) {
  const { activeRoom, rooms, wallet, setWallet, notify, soundEnabled, user } = useApp();
  const [baseAmount, setBaseAmount] = useState(10);
  const [multiplier, setMultiplier] = useState(initialMultiplier || 1);
  const [agreed, setAgreed] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  if (!selection) return null;

  const headerColor =
    selection.betValue === 'green'
      ? 'bg-[#18b660]'
      : selection.betValue === 'violet'
      ? 'bg-[#b659ff]'
      : selection.betValue === 'red'
      ? 'bg-[#fb5b5b]'
      : selection.betValue === 'big'
      ? 'bg-[#f7a841]'
      : selection.betValue === 'small'
      ? 'bg-[#5ba2f7]'
      : 'bg-[#18b660]';

  const totalRupees = baseAmount * multiplier;
  const currentPeriod = rooms[activeRoom]?.periodId;

  const estMultiplier =
    selection.betType === 'number' ? 8.82 : selection.betValue === 'violet' ? 4.41 : 1.96;

  const needsDeposit = user && wallet && wallet.can_play === false;

  const handlePlaceBet = async () => {
    if (!user) {
      notify('Please sign in first', 'error');
      return;
    }
    if (!agreed) {
      notify('Please agree to the presale rules', 'error');
      return;
    }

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
      notify(`Bet placed on ${selection.betValue.toUpperCase()} (${formatRupees(totalRupees * 100)})`, 'success');
      onBetPlaced();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[1px]">
      <div className="w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-[#25282e] shadow-2xl border-t border-white/10">
        {/* Header */}
        <div className={`${headerColor} px-4 py-3 text-center relative`}>
          <p className="text-xs font-semibold text-white/90">WinGo {activeRoom} • {currentPeriod}</p>
          <p className="mt-0.5 text-base font-extrabold uppercase text-white">
            Select: {selection.betValue}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 rounded-full bg-black/20 p-1 text-white hover:bg-black/35"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Base Stake */}
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-200">Balance</span>
            <div className="flex gap-1.5">
              {BASE_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBaseAmount(amt)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    baseAmount === amt ? `${headerColor} text-white` : 'bg-[#1b1d22] text-gray-300'
                  }`}
                >
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity / Multiplier */}
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-200">Quantity</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMultiplier((m) => Math.max(1, m - 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1b1d22] text-white hover:bg-white/10"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                type="number"
                min={1}
                max={100}
                value={multiplier}
                onChange={(e) => setMultiplier(Math.min(100, Math.max(1, Number(e.target.value) || 1)))}
                className="w-16 rounded-lg bg-[#1b1d22] py-1 text-center text-sm font-bold text-white outline-none"
              />
              <button
                type="button"
                onClick={() => setMultiplier((m) => Math.min(100, m + 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1b1d22] text-white hover:bg-white/10"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Quick Multiplier Chips */}
          <div className="flex justify-end gap-1.5">
            {QUICK_MULTS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMultiplier(m)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  multiplier === m ? `${headerColor} text-white` : 'bg-[#1b1d22] text-gray-400'
                }`}
              >
                X{m}
              </button>
            ))}
          </div>

          {/* Payout Preview */}
          <div className="flex items-center justify-between rounded-xl bg-[#1b1d22] px-3 py-2 text-xs">
            <span className="text-gray-400">Potential Win (~{estMultiplier}x)</span>
            <span className="font-bold text-emerald-400">
              ₹{(totalRupees * estMultiplier).toFixed(2)}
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
          <div className="border-t border-white/10 bg-[#1b1d22] p-3.5 space-y-2.5 text-center">
            <p className="text-xs font-bold text-amber-300">
              Deposit at least ₹999 to unlock playing &amp; use your ₹10 bonus
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#262930] py-2.5 text-xs font-bold text-gray-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDeposit?.();
                }}
                className="col-span-2 rounded-lg bg-[#16a34a] py-2.5 text-xs font-extrabold text-white hover:bg-[#15803d]"
              >
                Deposit ₹999 to Play
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="bg-[#1b1d22] py-3.5 text-sm font-bold text-gray-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceBet}
              className={`col-span-2 ${headerColor} py-3.5 text-sm font-extrabold text-white hover:brightness-110 disabled:opacity-60`}
            >
              {submitting ? 'Placing...' : `Total amount ₹${totalRupees.toLocaleString('en-IN')}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
