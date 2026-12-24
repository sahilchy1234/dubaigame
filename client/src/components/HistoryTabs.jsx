import React, { useState } from 'react';
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiFireFill,
} from '@remixicon/react';
import NumberBall from './NumberBall';
import { formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

function ColorDots({ color }) {
  if (color === 'green_violet') {
    return (
      <div className="flex items-center justify-center gap-1">
        <span className="h-2.5 w-2.5 rounded-sm bg-[#16a34a]" />
        <span className="h-2.5 w-2.5 rounded-sm bg-[#9333ea]" />
      </div>
    );
  }
  if (color === 'red_violet') {
    return (
      <div className="flex items-center justify-center gap-1">
        <span className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]" />
        <span className="h-2.5 w-2.5 rounded-sm bg-[#9333ea]" />
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center">
      <span className={`h-2.5 w-2.5 rounded-sm ${color === 'green' ? 'bg-[#16a34a]' : 'bg-[#dc2626]'}`} />
    </div>
  );
}

const ROW_HEIGHT = 32;

const HistoryTabs = React.memo(function HistoryTabs({
  loading = false,
  historyRounds,
  historyPage,
  historyTotalPages,
  onHistoryPageChange,
  chartData,
  chartPage,
  chartTotalPages,
  onChartPageChange,
  myBets,
  myFilter,
  onMyFilterChange,
  myAllRooms,
  onMyAllRoomsToggle,
}) {
  const { soundEnabled, user } = useApp();
  const [tab, setTab] = useState('game');

  const tabs = [
    { key: 'game', label: 'Game History' },
    { key: 'chart', label: 'Trend Chart' },
    { key: 'my', label: 'My Bets' },
  ];

  const trendRows = chartData?.recent || [];
  const svgHeight = Math.max(ROW_HEIGHT, trendRows.length * ROW_HEIGHT);
  const polylinePoints = trendRows
    .map((r, idx) => {
      const x = (Number(r.winning_number) + 0.5) * 10;
      const y = idx * ROW_HEIGHT + ROW_HEIGHT / 2;
      return `${x},${y}`;
    })
    .join(' ');

  const summary = chartData?.summary;
  const sampleSize = chartData?.sampleSize || 1;
  const bigPct = summary ? Math.round((summary.bigCount / sampleSize) * 100) : 50;
  const greenPct = summary ? Math.round((summary.greenCount / sampleSize) * 100) : 50;

  return (
    <div className="space-y-2.5">
      {/* Tab Buttons */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#252c64] border border-[#323b7a] p-1">
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                playTone('click', soundEnabled);
                setTab(t.key);
              }}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                active ? 'bg-[#3b82f6] text-white' : 'text-blue-200/75 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="overflow-hidden rounded-xl bg-[#252c64] border border-[#323b7a]">
        {tab === 'game' && (
          <div>
            {/* Live Distribution & Streak Bar */}
            {summary && (
              <div className="flex items-center justify-between gap-2 bg-[#191f4a] px-3 py-2 border-b border-[#323b7a] text-[10px]">
                <div className="flex items-center gap-2">
                  <span className="text-orange-400 font-bold">Big {bigPct}%</span>
                  <span className="text-blue-400 font-bold">Small {100 - bigPct}%</span>
                  <span className="text-emerald-400 font-bold">Green {greenPct}%</span>
                </div>
                {summary.sizeStreak?.count >= 2 && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 font-bold uppercase text-amber-300">
                    <RiFireFill className="h-3 w-3" />
                    {summary.sizeStreak.value} x{summary.sizeStreak.count}
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-4 bg-[#1d2353] px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-blue-200 border-b border-[#323b7a]">
              <span>Period</span>
              <span>Number</span>
              <span>Size</span>
              <span>Color</span>
            </div>
            <div className="divide-y divide-[#323b7a]">
              {historyRounds.map((r) => (
                <div key={r.period_id} className="grid grid-cols-4 items-center px-3 py-2 text-center text-xs">
                  <span className="font-mono text-[11px] text-gray-300 truncate tabular-nums">{r.period_id}</span>
                  <span
                    className={`text-sm font-extrabold tabular-nums ${
                      r.color?.includes('green') ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {r.winning_number}
                  </span>
                  <span
                    className={`font-bold uppercase text-[11px] ${
                      r.size === 'big' ? 'text-orange-400' : 'text-blue-400'
                    }`}
                  >
                    {r.size}
                  </span>
                  <ColorDots color={r.color} />
                </div>
              ))}
              {historyRounds.length === 0 &&
                (loading ? (
                  <div className="divide-y divide-[#323b7a]/50">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="grid grid-cols-4 items-center px-3 py-2.5 animate-pulse">
                        <div className="mx-auto h-3 w-20 rounded bg-white/10" />
                        <div className="mx-auto h-4 w-4 rounded bg-white/10" />
                        <div className="mx-auto h-3 w-10 rounded bg-white/10" />
                        <div className="mx-auto h-3 w-3 rounded bg-white/10" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-gray-500">No settled rounds yet.</p>
                ))}
            </div>

            {/* Pagination Footer */}
            {historyTotalPages > 1 && (
              <div className="flex items-center justify-between bg-[#1d2353] px-3 py-2 border-t border-[#323b7a] text-xs">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => onHistoryPageChange(historyPage - 1)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#252c64] border border-[#323b7a] px-2.5 py-1 font-semibold text-gray-200 disabled:opacity-35"
                >
                  <RiArrowLeftSLine className="h-4 w-4" /> Prev
                </button>
                <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                  Page {historyPage} / {historyTotalPages}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= historyTotalPages}
                  onClick={() => onHistoryPageChange(historyPage + 1)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#252c64] border border-[#323b7a] px-2.5 py-1 font-semibold text-gray-200 disabled:opacity-35"
                >
                  Next <RiArrowRightSLine className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'chart' && (
          <div className="p-3 space-y-3.5">
            {/* Bead Road (36 Rounds Big/Small & Color Grid) */}
            {chartData?.beadRoad?.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 mb-2">
                  <span>Bead Road (Last {chartData.beadRoad.length} Draws)</span>
                  <span className="text-[10px] text-gray-500">B = Big • S = Small</span>
                </div>
                <div className="grid grid-cols-12 gap-1 rounded-lg bg-[#191f4a] border border-[#323b7a]/60 p-2">
                  {chartData.beadRoad.map((r) => (
                    <div
                      key={r.period_id}
                      title={`${r.period_id}: #${r.winning_number} (${r.size})`}
                      className={`flex h-6 items-center justify-center rounded text-[10px] font-black text-white ${
                        r.color?.includes('green') ? 'bg-[#16a34a]' : 'bg-[#dc2626]'
                      }`}
                    >
                      {r.size[0].toUpperCase()}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Hits & Missing Stats for 0-9 */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 mb-2">
                <span>Digit Stats (Last {chartData?.sampleSize || 0})</span>
              </div>
              <div className="rounded-lg bg-[#191f4a] border border-[#323b7a]/60 p-2 space-y-1.5">
                <div className="grid grid-cols-[52px_1fr] items-center gap-1">
                  <span className="text-[10px] font-bold text-gray-500">Digit</span>
                  <div className="grid grid-cols-10 place-items-center">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <NumberBall key={n} num={n} size="xs" />
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-[52px_1fr] items-center gap-1">
                  <span className="text-[10px] font-bold text-gray-400">Hits</span>
                  <div className="grid grid-cols-10 text-center">
                    {(chartData?.frequencies || Array(10).fill(0)).map((cnt, idx) => (
                      <span key={idx} className="text-[11px] font-bold text-emerald-400 tabular-nums">
                        {cnt}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-[52px_1fr] items-center gap-1">
                  <span className="text-[10px] font-bold text-gray-400">Missing</span>
                  <div className="grid grid-cols-10 text-center">
                    {(chartData?.missing || Array(10).fill(0)).map((m, idx) => (
                      <span
                        key={idx}
                        className={`text-[11px] font-bold tabular-nums ${
                          m >= 15 ? 'text-amber-400' : 'text-gray-400'
                        }`}
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Connected SVG Trend Chart */}
            <div>
              <p className="text-[11px] font-semibold text-gray-400 mb-2">
                Recent Trend (Connected)
              </p>

              <div className="rounded-lg bg-[#191f4a] border border-[#323b7a]/60 overflow-hidden">
                <div className="grid grid-cols-[64px_1fr_28px] items-center bg-[#1d2353] px-2 py-1.5 text-[10px] font-bold uppercase text-slate-300">
                  <span>Period</span>
                  <div className="grid grid-cols-10 text-center">
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                      <span key={n}>{n}</span>
                    ))}
                  </div>
                  <span className="text-right">B/S</span>
                </div>

                <div className="relative max-h-96 overflow-y-auto no-scrollbar">
                  <div className="relative" style={{ height: `${svgHeight}px` }}>
                    {trendRows.length > 1 && (
                      <svg
                        viewBox={`0 0 100 ${svgHeight}`}
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute top-0 bottom-0 left-[68px] right-[32px] h-full w-[calc(100%-100px)] z-0"
                      >
                        <polyline
                          fill="none"
                          stroke="#ef4444"
                          strokeWidth="1.5"
                          vectorEffect="non-scaling-stroke"
                          points={polylinePoints}
                        />
                      </svg>
                    )}

                    <div className="relative z-10 divide-y divide-[#323b7a]/50">
                      {trendRows.map((r) => (
                        <div
                          key={r.period_id}
                          style={{ height: `${ROW_HEIGHT}px` }}
                          className="grid grid-cols-[64px_1fr_28px] items-center px-2"
                        >
                          <span className="font-mono text-[10px] text-gray-400 tabular-nums">
                            {r.period_id.slice(-7)}
                          </span>
                          <div className="grid grid-cols-10 place-items-center">
                            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
                              n === r.winning_number ? (
                                <NumberBall key={n} num={n} size="xs" />
                              ) : (
                                <span
                                  key={n}
                                  className="text-[10px] text-gray-600 tabular-nums"
                                >
                                  {n}
                                </span>
                              )
                            )}
                          </div>
                          <span
                            className={`text-right text-[10px] font-bold uppercase ${
                              r.size === 'big' ? 'text-orange-400' : 'text-blue-400'
                            }`}
                          >
                            {r.size[0]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Chart History Pagination */}
                {chartTotalPages > 1 && (
                  <div className="flex items-center justify-between bg-[#1d2353] px-3 py-2 border-t border-[#323b7a] text-xs">
                    <button
                      type="button"
                      disabled={chartPage <= 1}
                      onClick={() => onChartPageChange(chartPage - 1)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#252c64] border border-[#323b7a] px-2.5 py-1 font-semibold text-gray-200 disabled:opacity-35"
                    >
                      <RiArrowLeftSLine className="h-4 w-4" /> Newer
                    </button>
                    <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                      Page {chartPage} / {chartTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={chartPage >= chartTotalPages}
                      onClick={() => onChartPageChange(chartPage + 1)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#252c64] border border-[#323b7a] px-2.5 py-1 font-semibold text-gray-200 disabled:opacity-35"
                    >
                      Older <RiArrowRightSLine className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'my' && (
          <div className="p-3 space-y-2.5">
            {/* Filter Controls */}
            {user && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1">
                  {['all', 'won', 'lost', 'pending'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onMyFilterChange(st)}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase ${
                        myFilter === st ? 'bg-[#3b82f6] text-white' : 'bg-[#191f4a] text-slate-300 hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onMyAllRoomsToggle}
                  className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                    myAllRooms ? 'bg-amber-500/20 text-amber-300' : 'bg-[#191f4a] text-slate-300'
                  }`}
                >
                  {myAllRooms ? 'All Rooms' : 'This Room'}
                </button>
              </div>
            )}

            {!user ? (
              <p className="py-6 text-center text-xs text-gray-500">Sign in to view your bet history.</p>
            ) : myBets.length === 0 ? (
              <p className="py-6 text-center text-xs text-gray-500">No matching bets found.</p>
            ) : (
              <div className="space-y-1.5">
                {myBets.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg bg-[#191f4a] border border-[#323b7a]/60 px-3 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#252c64] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          {b.bet_value}
                        </span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-400">
                          {b.room}
                        </span>
                        <span className="font-mono text-[11px] text-gray-400 tabular-nums">{b.period_id}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-gray-400 tabular-nums">
                        Stake: {formatRupees(b.total_amount)} (X{b.multiplier})
                        {b.winning_number !== null && b.winning_number !== undefined && (
                          <span className="ml-2 text-gray-300">• Result: #{b.winning_number}</span>
                        )}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      {b.status === 'pending' && (
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                          Pending
                        </span>
                      )}
                      {b.status === 'won' && (
                        <span className="text-xs font-extrabold text-emerald-400">
                          +{formatRupees(b.payout_amount)}
                        </span>
                      )}
                      {b.status === 'lost' && (
                        <span className="text-xs font-bold text-red-400">
                          -{formatRupees(b.total_amount)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default HistoryTabs;
