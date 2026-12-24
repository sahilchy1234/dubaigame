import React from 'react';
import { X } from 'lucide-react';
import { useEscapeClose } from '../utils/useModalDismiss';

export default function HowToPlayModal({ onClose }) {
  useEscapeClose(onClose);
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-[400px] rounded-2xl bg-[#25282e] border border-white/10 shadow-2xl overflow-hidden animate-modal-pop">
        <div className="flex items-center justify-between bg-[#18b660] px-4 py-3">
          <h3 className="text-base font-extrabold text-white">How to Play WinGo</h3>
          <button type="button" onClick={onClose} className="rounded-full bg-black/20 p-1 text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs text-gray-300 leading-relaxed">
          <p>
            Choose a timed room (<strong>30sec, 1Min, 3Min, 5Min</strong>). Betting closes during the final{' '}
            <strong className="text-amber-300">5 seconds</strong> of every round.
          </p>
          <div className="rounded-xl bg-[#1c1e23] p-3 space-y-1.5 border border-white/5">
            <p>
              <span className="font-bold text-emerald-400">Green (1, 3, 7, 9):</span> Pays <strong>1.96x</strong> (or{' '}
              <strong>1.47x</strong> if result is 5)
            </p>
            <p>
              <span className="font-bold text-red-400">Red (2, 4, 6, 8):</span> Pays <strong>1.96x</strong> (or{' '}
              <strong>1.47x</strong> if result is 0)
            </p>
            <p>
              <span className="font-bold text-purple-400">Violet (0, 5):</span> Pays <strong>4.41x</strong>
            </p>
            <p>
              <span className="font-bold text-[#f7a841]">Big (5–9)</span> /{' '}
              <span className="font-bold text-[#5ba2f7]">Small (0–4):</span> Pays <strong>1.96x</strong>
            </p>
            <p>
              <span className="font-bold text-white">Exact Number (0–9):</span> Pays <strong>8.82x</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-full bg-[#18b660] py-2.5 text-sm font-extrabold text-white"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
