import React from 'react';
import { Clock, ArrowRight } from 'lucide-react';
import { RiVipCrownFill, RiTeamFill } from '@remixicon/react';
import { useApp } from '../context/AppContext';
import { formatRupees } from '../utils/api';
import { playTone } from '../utils/sound';

const ROOM_CARDS = [
  { key: '30s', title: 'WinGo 30sec', sub: 'Fast 30s rounds', img: '/images/room-30s.jpg' },
  { key: '1m', title: 'WinGo 1Min', sub: 'Classic 60s play', img: '/images/room-1m.jpg' },
  { key: '3m', title: 'WinGo 3Min', sub: 'Tactical 3m rounds', img: '/images/vip-banner.jpg' },
  { key: '5m', title: 'WinGo 5Min', sub: 'High-stake 5m', img: '/images/room-5m.jpg' },
];

const RECENT_WINNERS = [
  { user: 'Mem***482', game: 'WinGo 30sec', amount: 441000 },
  { user: 'Mem***910', game: 'WinGo 1Min', amount: 196000 },
  { user: 'Mem***127', game: 'WinGo 30sec', amount: 882000 },
  { user: 'Mem***653', game: 'WinGo 3Min', amount: 98000 },
];

export default function HomePage({ onNavigate, onOpenDeposit, onOpenAuth }) {
  const { user, wallet, rooms, setActiveRoom, soundEnabled } = useApp();

  const enterRoom = (roomKey) => {
    playTone('click', soundEnabled);
    setActiveRoom(roomKey);
    onNavigate('game');
  };

  return (
    <div className="space-y-4">
      {/* Real Artwork Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-[#252c64] border border-[#323b7a]">
        <img
          src="/images/hero-arena.jpg"
          alt="Dubai.Game Arena"
          className="h-44 w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-transparent p-4 flex flex-col justify-end">
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-xl font-black tracking-tight text-white">Dubai.Game</h1>
              <p className="text-xs text-gray-300">WinGo Color &amp; Big-Small Arena</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-gray-400">Balance</p>
              <p className="text-sm font-extrabold text-emerald-400 tabular-nums">
                {formatRupees(wallet?.balance || 0)}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => enterRoom('30s')}
              className="rounded-xl bg-[#3b82f6] py-2 text-xs font-bold text-white hover:bg-[#2563eb] transition"
            >
              Play WinGo 30s
            </button>
            {user ? (
              <button
                type="button"
                onClick={onOpenDeposit}
                className="rounded-lg bg-white/15 py-2 text-xs font-bold text-white hover:bg-white/25 transition"
              >
                Deposit
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="rounded-lg bg-white/15 py-2 text-xs font-bold text-white hover:bg-white/25 transition"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Graphic Game Room Cards */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold text-gray-300">Live Rooms</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {ROOM_CARDS.map((card) => {
            const state = rooms[card.key] || { remaining: 0 };
            const mins = String(Math.floor((state.remaining || 0) / 60)).padStart(2, '0');
            const secs = String((state.remaining || 0) % 60).padStart(2, '0');
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => enterRoom(card.key)}
                className="relative overflow-hidden rounded-2xl bg-[#252c64] border border-[#323b7a] h-28 text-left group"
              >
                <img
                  src={card.img}
                  alt={card.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-black/20 p-3 flex flex-col justify-between">
                  <div className="flex justify-end">
                    <span className="inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-400 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {mins}:{secs}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-white">{card.title}</p>
                    <p className="text-[11px] text-gray-300">{card.sub}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* VIP Club Banner with Artwork */}
      <button
        type="button"
        onClick={() => {
          playTone('click', soundEnabled);
          onNavigate('activity');
        }}
        className="relative overflow-hidden flex w-full items-center justify-between rounded-2xl bg-[#252c64] border border-[#323b7a] p-3.5 text-left"
      >
        <img
          src="/images/vip-banner.jpg"
          alt="Dubai VIP Club"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/20 text-amber-300">
            <RiVipCrownFill className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-amber-300">Dubai VIP Club &amp; Daily Streak</p>
            <p className="text-[11px] text-gray-200">Up to 1.00% rebate, monthly salary &amp; ₹3,000 bonus</p>
          </div>
        </div>
        <ArrowRight className="relative z-10 h-4 w-4 text-amber-300" />
      </button>

      {/* Refer & Earn Banner */}
      <button
        type="button"
        onClick={() => {
          playTone('click', soundEnabled);
          onNavigate('referral');
        }}
        className="flex w-full items-center justify-between rounded-2xl bg-[#252c64] border border-[#323b7a] p-3.5 text-left hover:bg-[#2c3475] transition"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <RiTeamFill className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-white">Refer &amp; Earn Agent Program</p>
            <p className="text-[11px] text-gray-400">Get ₹50 per invite + 1.0% lifetime bet commission</p>
          </div>
        </div>
        <ArrowRight className="h-4 w-4 text-emerald-400" />
      </button>

      {/* Clean Winners List */}
      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#323b7a]">
          <span className="text-xs font-bold text-gray-200">Recent Payouts</span>
        </div>
        <div className="divide-y divide-[#323b7a]">
          {RECENT_WINNERS.map((w, i) => (
            <div key={i} className="flex items-center justify-between px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                <img
                  src="/images/avatar.jpg"
                  alt=""
                  className="h-6 w-6 rounded-full object-cover"
                />
                <div>
                  <span className="font-mono font-semibold text-gray-200">{w.user}</span>
                  <span className="ml-2 text-[11px] text-gray-500">{w.game}</span>
                </div>
              </div>
              <span className="font-bold text-emerald-400 tabular-nums">+{formatRupees(w.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
