import React from 'react';
import { RiShuffleLine } from '@remixicon/react';
import NumberBall from './NumberBall';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const MULTIPLIERS = [1, 5, 10, 20, 50, 100];

const BettingBoard = React.memo(function BettingBoard({ selectedMultiplier, setSelectedMultiplier, onSelectBet }) {
  const { activeRoom, rooms, soundEnabled } = useApp();
  const current = rooms[activeRoom] || { remaining: 30, status: 'open' };
  const isLocked = current.status === 'locked' || (current.remaining > 0 && current.remaining <= 5);

  const handleRandom = () => {
    playTone('click', soundEnabled);
    const randNum = Math.floor(Math.random() * 10);
    onSelectBet({ betType: 'number', betValue: String(randNum) });
  };

  return (
    <div className="relative rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5">
      {/* 5-second Lockout Overlay */}
      {isLocked && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-xl bg-black/85 animate-modal-pop">
          <div className="flex items-center gap-2.5 tabular-nums">
            <span className="flex h-16 w-14 items-center justify-center rounded-lg bg-[#16a34a] text-4xl font-black text-white animate-lock-pulse">
              0
            </span>
            <span
              key={current.remaining}
              className="flex h-16 w-14 items-center justify-center rounded-lg bg-[#16a34a] text-4xl font-black text-white animate-ball-pop"
            >
              {current.remaining}
            </span>
          </div>
          <p className="mt-2.5 text-xs font-semibold text-gray-300">Drawing Result...</p>
        </div>
      )}

      {/* Color Buttons */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => {
            playTone('click', soundEnabled);
            onSelectBet({ betType: 'color', betValue: 'green' });
          }}
          className="flex flex-col items-center rounded-lg bg-[#16a34a] py-2 text-white hover:bg-[#15803d] active:scale-[0.98] transition"
        >
          <span className="text-xs font-bold">Green</span>
          <span className="text-[10px] text-white/80">1.96x</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playTone('click', soundEnabled);
            onSelectBet({ betType: 'color', betValue: 'violet' });
          }}
          className="flex flex-col items-center rounded-lg bg-[#9333ea] py-2 text-white hover:bg-[#7e22ce] active:scale-[0.98] transition"
        >
          <span className="text-xs font-bold">Violet</span>
          <span className="text-[10px] text-white/80">4.41x</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playTone('click', soundEnabled);
            onSelectBet({ betType: 'color', betValue: 'red' });
          }}
          className="flex flex-col items-center rounded-lg bg-[#dc2626] py-2 text-white hover:bg-[#b91c1c] active:scale-[0.98] transition"
        >
          <span className="text-xs font-bold">Red</span>
          <span className="text-[10px] text-white/80">1.96x</span>
        </button>
      </div>

      {/* 0-9 Number Balls */}
      <div className="mt-3 grid grid-cols-5 place-items-center gap-y-3 rounded-xl bg-[#191f4a] p-3">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <NumberBall
            key={n}
            num={n}
            size="md"
            onClick={() => {
              playTone('click', soundEnabled);
              onSelectBet({ betType: 'number', betValue: String(n) });
            }}
          />
        ))}
      </div>

      {/* Random & Multiplier Row */}
      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={handleRandom}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#191f4a] border border-rose-400/50 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 active:scale-95 transition"
        >
          <RiShuffleLine className="h-3 w-3" />
          <span>Random</span>
        </button>
        {MULTIPLIERS.map((m) => {
          const active = selectedMultiplier === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => {
                playTone('click', soundEnabled);
                setSelectedMultiplier(m);
              }}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums transition ${
                active ? 'bg-[#3b82f6] text-white' : 'bg-[#191f4a] text-blue-200 hover:bg-white/10'
              }`}
            >
              X{m}
            </button>
          );
        })}
      </div>

      {/* Big / Small Split Bar */}
      <div className="mt-3 grid grid-cols-2 overflow-hidden rounded-lg">
        <button
          type="button"
          onClick={() => {
            playTone('click', soundEnabled);
            onSelectBet({ betType: 'size', betValue: 'big' });
          }}
          className="flex items-center justify-center gap-1.5 bg-[#ea580c] py-2.5 text-xs font-extrabold text-white hover:bg-[#c2410c] active:scale-[0.98] transition"
        >
          <span>Big</span>
          <span className="text-[10px] font-semibold text-white/80">5–9 • 1.96x</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playTone('click', soundEnabled);
            onSelectBet({ betType: 'size', betValue: 'small' });
          }}
          className="flex items-center justify-center gap-1.5 bg-[#2563eb] py-2.5 text-xs font-extrabold text-white hover:bg-[#1d4ed8] active:scale-[0.98] transition"
        >
          <span>Small</span>
          <span className="text-[10px] font-semibold text-white/80">0–4 • 1.96x</span>
        </button>
      </div>
    </div>
  );
});

export default BettingBoard;
