import React from 'react';
import { FaClock, FaArrowRight, FaTrophy, FaRocket, FaCoins, FaFutbol, FaWandMagicSparkles, FaBoxOpen, FaCircleDot } from 'react-icons/fa6';
import { FcVip, FcConferenceCall, FcIdea, FcDonate } from 'react-icons/fc';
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

export default function HomePage({ onNavigate, onOpenMiniGame, onOpenDeposit, onOpenAuth }) {
  const { user, wallet, rooms, setActiveRoom, soundEnabled } = useApp();

  const enterRoom = (roomKey) => {
    playTone('click', soundEnabled);
    setActiveRoom(roomKey);
    onNavigate('game');
  };

  return (
    <div className="space-y-4">
      {/* Real Artwork Hero Banner */}
      <div className="relative overflow-hidden rounded-xl bg-[#1b1d22]">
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
              className="rounded-lg bg-[#16a34a] py-2 text-xs font-bold text-white hover:bg-[#15803d] transition"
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
                className="relative overflow-hidden rounded-xl bg-[#1b1d22] h-28 text-left group"
              >
                <img
                  src={card.img}
                  alt={card.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-black/20 p-3 flex flex-col justify-between">
                  <div className="flex justify-end">
                    <span className="inline-flex items-center gap-1 rounded-md bg-black/70 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-400 tabular-nums">
                      <FaClock className="h-3 w-3" />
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

      {/* Instant Mini-Games Section */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold text-gray-300">Instant Mini-Games</h2>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('spin');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-amber-400/50 transition"
          >
            <FcVip className="h-7 w-7" />
            <p className="mt-2 text-xs font-extrabold text-white">Lucky Spin</p>
            <p className="text-[10px] text-amber-300 font-semibold">Win up to ₹500</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('mines');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-emerald-400/50 transition"
          >
            <FcIdea className="h-7 w-7" />
            <p className="mt-2 text-xs font-extrabold text-white">Dubai Mines</p>
            <p className="text-[10px] text-emerald-400 font-semibold">5×5 Diamonds</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('flip');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-emerald-400/50 transition"
          >
            <FcDonate className="h-7 w-7" />
            <p className="mt-2 text-xs font-extrabold text-white">Card Flip</p>
            <p className="text-[10px] text-emerald-400 font-semibold">Instant 5.5x</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('limbo');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-amber-400/50 transition"
          >
            <FaRocket className="h-6 w-6 text-amber-400" />
            <p className="mt-2.5 text-xs font-extrabold text-white">Dubai Limbo</p>
            <p className="text-[10px] text-amber-300 font-semibold">Up to 100x</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('coin');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-amber-400/50 transition"
          >
            <FaCoins className="h-6 w-6 text-amber-300" />
            <p className="mt-2.5 text-xs font-extrabold text-white">Coin Ladder</p>
            <p className="text-[10px] text-emerald-400 font-semibold">Up to 55x</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('penalty');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-emerald-400/50 transition"
          >
            <FaFutbol className="h-6 w-6 text-emerald-400" />
            <p className="mt-2.5 text-xs font-extrabold text-white">Penalty</p>
            <p className="text-[10px] text-emerald-400 font-semibold">Goal 12x</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('scratch');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-amber-400/50 transition"
          >
            <FaWandMagicSparkles className="h-6 w-6 text-amber-300" />
            <p className="mt-2.5 text-xs font-extrabold text-white">Gold Scratch</p>
            <p className="text-[10px] text-amber-300 font-semibold">Match 50x</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('chests');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-orange-400/50 transition"
          >
            <FaBoxOpen className="h-6 w-6 text-orange-400" />
            <p className="mt-2.5 text-xs font-extrabold text-white">Chests</p>
            <p className="text-[10px] text-orange-300 font-semibold">Pick 8x Box</p>
          </button>

          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenMiniGame?.('roulette');
            }}
            className="rounded-xl bg-[#1b1d22] border border-[#262930] p-3 text-left hover:border-rose-400/50 transition"
          >
            <FaCircleDot className="h-6 w-6 text-rose-400" />
            <p className="mt-2.5 text-xs font-extrabold text-white">Roulette 15s</p>
            <p className="text-[10px] text-rose-300 font-semibold">Zero 14x</p>
          </button>
        </div>
      </div>

      {/* VIP Club Banner with Artwork */}
      <button
        type="button"
        onClick={() => {
          playTone('click', soundEnabled);
          onNavigate('activity');
        }}
        className="relative overflow-hidden flex w-full items-center justify-between rounded-xl bg-[#1b1d22] p-3.5 text-left"
      >
        <img
          src="/images/vip-banner.jpg"
          alt="Dubai VIP Club"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#121316]/80">
            <FcVip className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-amber-300">Dubai VIP Club &amp; Daily Streak</p>
            <p className="text-[11px] text-gray-200">Up to 1.00% rebate, monthly salary &amp; ₹3,000 bonus</p>
          </div>
        </div>
        <FaArrowRight className="relative z-10 h-4 w-4 text-amber-300" />
      </button>

      {/* Refer & Earn Banner */}
      <button
        type="button"
        onClick={() => {
          playTone('click', soundEnabled);
          onNavigate('referral');
        }}
        className="flex w-full items-center justify-between rounded-xl bg-[#1b1d22] p-3.5 text-left hover:bg-[#22252c] transition"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#121316]">
            <FcConferenceCall className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-white">Refer &amp; Earn Agent Program</p>
            <p className="text-[11px] text-emerald-400 font-semibold">Get ₹500 per invite + 5.0% lifetime bet commission</p>
          </div>
        </div>
        <FaArrowRight className="h-4 w-4 text-emerald-400" />
      </button>

      {/* Clean Winners List */}
      <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#262930]">
          <FaTrophy className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-xs font-bold text-gray-300">Recent Payouts</span>
        </div>
        <div className="divide-y divide-[#262930]">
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
