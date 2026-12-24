import React, { useEffect, useRef, useState } from 'react';
import { Trophy, XCircle, X } from 'lucide-react';
import NumberBall from './NumberBall';
import { formatRupees } from '../utils/api';
import { useEscapeClose } from '../utils/useModalDismiss';

const CONFETTI_COLORS = ['#fbbf24', '#22c55e', '#a855f7', '#ef4444', '#38bdf8', '#ffffff'];

function WinSprinkles() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const cx = canvas.width / 2;
    const cy = canvas.height * 0.42;

    const particles = Array.from({ length: 95 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 95 + (Math.random() - 0.5) * 0.5;
      const speed = 4 + Math.random() * 10;
      return {
        x: cx + (Math.random() - 0.5) * 40,
        y: cy + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.5,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        alpha: 1,
      };
    });

    const start = performance.now();
    const draw = (now) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let alive = false;
      for (const p of particles) {
        p.vy += 0.22; // gravity
        p.vx *= 0.985; // air drag
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (elapsed > 1800) {
          p.alpha = Math.max(0, p.alpha - 0.02);
        }
        if (p.alpha > 0 && p.y < canvas.height + 40) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (alive && elapsed < 3600) {
        animId = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[55]" />;
}

export default function ResultModal({ result, onClose }) {
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [paused, setPaused] = useState(false);

  useEscapeClose(onClose, Boolean(result));

  useEffect(() => {
    setSecondsLeft(5);
    setPaused(false);
  }, [result]);

  useEffect(() => {
    if (!result || paused) return;
    if (secondsLeft <= 0) {
      onClose();
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [result, paused, secondsLeft, onClose]);

  if (!result) return null;

  const { round, bets } = result;
  const totalStake = bets.reduce((s, b) => s + (b.total_amount || 0), 0);
  const totalPayout = bets.reduce((s, b) => s + (b.payout_amount || 0), 0);
  const isWin = totalPayout > 0;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      {isWin && <WinSprinkles />}
      <div
        onClick={() => setPaused(true)}
        className="relative z-[56] w-full max-w-[360px] rounded-2xl bg-[#1d2353] border border-[#323b7a] overflow-hidden animate-modal-pop"
      >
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
                isWin ? 'bg-amber-400 text-gray-900 animate-trophy-bounce' : 'bg-red-500/30 text-red-200'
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
          <div className="flex items-center justify-between rounded-xl bg-[#191f4a] border border-[#323b7a]/60 px-3.5 py-3">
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
            <NumberBall num={round.winning_number} size="lg" className="animate-ball-pop" />
          </div>

          {/* Payout / Loss Box */}
          <div className="rounded-xl bg-[#191f4a] border border-[#323b7a]/60 p-3.5 text-center">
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
            className={`w-full rounded-xl py-2.5 text-xs font-bold text-white ${
              isWin ? 'bg-[#3b82f6] hover:bg-[#2563eb]' : 'bg-[#252c64] border border-[#323b7a] hover:bg-[#2d3678]'
            }`}
          >
            {paused ? 'Continue Playing' : `Continue Playing (${secondsLeft}s)`}
          </button>
          {!paused && (
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-1000 ease-linear ${
                  isWin ? 'bg-emerald-400' : 'bg-gray-400'
                }`}
                style={{ width: `${(secondsLeft / 5) * 100}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
