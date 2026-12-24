import React from 'react';
import { Trophy, XCircle, X } from 'lucide-react';
import NumberBall from './NumberBall';
import { formatRupees } from '../utils/api';

export default function ResultModal({ result, onClose }) {
  if (!result) return null;

  const { round, bets } = result;
  const totalStake = bets.reduce((s, b) => s + (b.total_amount || 0), 0);
  const totalPayout = bets.reduce((s, b) => s + (b.payout_amount || 0), 0);
  const isWin = totalPayout > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-[360px] rounded-xl bg-[#1b1d22] overflow-hidden animate-modal-pop">
        {/* Graphic Header */}
        <div className="relative h-36 overflow-hidden">
          <img
            src={isWin ? '/images/vip-banner.jpg' : '/images/hero-arena.jpg'}
            alt={isWin ? 'Congratulations' : 'Round Result'}
            className="h-full w-full object-cover opacity-80"
          />
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center p-4 ${
              isWin ? 'bg-emerald-950/65' : 'bg-red-950/75'
            }`}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 rounded-lg bg-black/40 p-1 text-white hover:bg-black/60"
            >
              <X className="h-4 w-4" />
            </button>

            <div
              className={`mb-1.5 flex h-11 w-11 items-center justify-center rounded-full ${
                isWin ? 'bg-amber-400 text-gray-900' : 'bg-red-500/30 text-red-200'
              }`}
            >
              {isWin ? <Trophy className="h-6 w-6" /> : <XCircle className="h-6 w-6" />}
            </div>
            <h3 className="text-lg font-black uppercase tracking-wider text-white">
              {isWin ? 'Congratulations!' : 'Sorry!'}
            </h3>
            <p className="text-xs font-medium text-gray-200">
              {isWin ? 'You won this round' : 'Better luck next round'}
            </p>
          </div>
        </div>

        {/* Winning Outcome Details */}
        <div className="p-4 space-y-3.5">
          <div className="flex items-center justify-between rounded-xl bg-[#121316] px-3.5 py-3">
            <div>
              <p className="text-[11px] font-semibold text-gray-400">
                WinGo {round.room} • {round.period_id}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    round.color?.includes('green')
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-red-500/20 text-red-400'
                  }`}
                >
                  {round.color?.replace('_', ' + ')}
                </span>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    round.size === 'big'
                      ? 'bg-orange-500/20 text-orange-400'
                      : 'bg-blue-500/20 text-blue-400'
                  }`}
                >
                  {round.size}
                </span>
              </div>
            </div>
            <NumberBall num={round.winning_number} size="lg" />
          </div>

          {/* Payout / Loss Box */}
          <div className="rounded-xl bg-[#121316] p-3.5 text-center">
            <p className="text-xs text-gray-400">
              {isWin ? 'Total Payout Credited' : 'Total Stake'}
            </p>
            <p
              className={`mt-1 text-2xl font-black tabular-nums ${
                isWin ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {isWin ? `+${formatRupees(totalPayout)}` : `-${formatRupees(totalStake)}`}
            </p>
            <p className="mt-1 text-[11px] text-gray-500 tabular-nums">
              {bets.length} bet{bets.length > 1 ? 's' : ''} settled • Stake: {formatRupees(totalStake)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-full rounded-lg py-2.5 text-xs font-bold text-white ${
              isWin ? 'bg-[#16a34a] hover:bg-[#15803d]' : 'bg-[#262930] hover:bg-[#32363f]'
            }`}
          >
            Continue Playing
          </button>
        </div>
      </div>
    </div>
  );
}
