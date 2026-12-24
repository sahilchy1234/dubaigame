import React from 'react';
import {
  RiFlashlightFill,
  RiTimeFill,
  RiFireFill,
  RiVipCrownFill,
  RiBookOpenFill,
} from '@remixicon/react';
import NumberBall from './NumberBall';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const ROOM_LIST = [
  { key: '30s', line1: 'WinGo', line2: '30sec', icon: RiFlashlightFill },
  { key: '1m', line1: 'WinGo', line2: '1Min', icon: RiFireFill },
  { key: '3m', line1: 'WinGo', line2: '3Min', icon: RiTimeFill },
  { key: '5m', line1: 'WinGo', line2: '5Min', icon: RiVipCrownFill },
];

const TimerBanner = React.memo(function TimerBanner({ recentRounds, onOpenHowToPlay }) {
  const { activeRoom, setActiveRoom, rooms, soundEnabled } = useApp();
  const current = rooms[activeRoom] || { periodId: '20261220100051379', remaining: 30 };

  const mins = String(Math.floor((current.remaining || 0) / 60)).padStart(2, '0');
  const secs = String((current.remaining || 0) % 60).padStart(2, '0');
  const isUrgent = (current.remaining || 0) > 0 && (current.remaining || 0) <= 5;
  const lastFive = recentRounds.slice(0, 5);

  return (
    <div className="space-y-3">
      {/* 4 Room Selector Tabs */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#252c64] border border-[#323b7a] p-1.5">
        {ROOM_LIST.map((r) => {
          const Icon = r.icon;
          const isActive = activeRoom === r.key;
          return (
            <button
              key={r.key}
              type="button"
              onClick={() => {
                playTone('click', soundEnabled);
                setActiveRoom(r.key);
              }}
              className={`flex flex-col items-center justify-center rounded-lg py-2 transition ${
                isActive ? 'bg-[#3b82f6] text-white' : 'text-blue-200/70 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="mb-1 h-4 w-4" />
              <span className="text-[11px] font-semibold leading-tight">{r.line1}</span>
              <span className="text-[11px] font-bold leading-tight">{r.line2}</span>
            </button>
          );
        })}
      </div>

      {/* Draw Ticket Card */}
      <div className="relative overflow-hidden rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5">
        <img
          src="/images/room-30s.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="relative z-10 flex items-stretch justify-between">
          <div className="flex flex-col justify-between pr-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playTone('click', soundEnabled);
                  onOpenHowToPlay();
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                <RiBookOpenFill className="h-3 w-3 text-emerald-400" />
                <span>Rules</span>
              </button>
              <span className="text-xs font-bold text-emerald-400">
                {ROOM_LIST.find((r) => r.key === activeRoom)?.line1}{' '}
                {ROOM_LIST.find((r) => r.key === activeRoom)?.line2}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-1.5">
              {lastFive.length > 0 ? (
                lastFive.map((rnd, idx) => (
                  <NumberBall
                    key={rnd.period_id}
                    num={rnd.winning_number}
                    size="sm"
                    className={idx === 0 ? 'animate-ball-pop' : ''}
                  />
                ))
              ) : (
                [0, 1, 2, 3, 4].map((i) => (
                  <span key={i} className="h-7 w-7 rounded-full bg-white/10 animate-pulse" />
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col items-end justify-between pl-2">
            <span className={`text-[11px] font-semibold ${isUrgent ? 'text-red-400' : 'text-gray-300'}`}>
              {isUrgent ? 'Closing soon' : 'Time remaining'}
            </span>

            <div className="my-1.5 flex items-center gap-1 tabular-nums">
              <span className="flex h-8 w-6 items-center justify-center rounded bg-[#191f4a] text-base font-extrabold text-white">
                {mins[0]}
              </span>
              <span className="flex h-8 w-6 items-center justify-center rounded bg-[#191f4a] text-base font-extrabold text-white">
                {mins[1]}
              </span>
              <span className={`px-0.5 text-base font-extrabold ${isUrgent ? 'text-red-400' : 'text-sky-400'}`}>:</span>
              <span
                key={`s0-${secs[0]}`}
                className={`flex h-8 w-6 items-center justify-center rounded bg-[#191f4a] text-base font-extrabold animate-digit-flip ${isUrgent ? 'text-red-400' : 'text-white'}`}
              >
                {secs[0]}
              </span>
              <span
                key={`s1-${secs[1]}`}
                className={`flex h-8 w-6 items-center justify-center rounded bg-[#191f4a] text-base font-extrabold animate-digit-flip ${isUrgent ? 'text-red-400' : 'text-white'}`}
              >
                {secs[1]}
              </span>
            </div>

            <span className="font-mono text-[11px] font-semibold text-gray-300 tabular-nums">
              {current.periodId}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
});

export default TimerBanner;
