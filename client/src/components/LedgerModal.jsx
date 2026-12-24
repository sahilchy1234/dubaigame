import React, { useEffect, useState } from 'react';
import { RiCloseLine } from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { useEscapeClose } from '../utils/useModalDismiss';

export default function LedgerModal({ onClose }) {
  const { user } = useApp();
  const [filter, setFilter] = useState('all');
  const [txs, setTxs] = useState([]);

  useEscapeClose(onClose);

  useEffect(() => {
    if (!user) return;
    apiFetch(`/api/wallet/transactions?type=${filter}`)
      .then((data) => setTxs(data.transactions || []))
      .catch(() => {});
  }, [user, filter]);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-[420px] flex-col rounded-2xl bg-[#1d2353] border border-[#323b7a] overflow-hidden animate-modal-pop">
        <div className="flex items-center justify-between bg-[#252c64] px-4 py-3 border-b border-[#323b7a]">
          <h3 className="text-sm font-extrabold text-white">Wallet Ledger &amp; Transactions</h3>
          <button type="button" onClick={onClose} className="rounded-lg bg-black/30 p-1 text-gray-300">
            <RiCloseLine className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto p-3 border-b border-[#323b7a] no-scrollbar">
          {['all', 'deposit', 'withdraw', 'bet', 'win'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1 text-[11px] font-bold capitalize ${
                filter === f ? 'bg-[#3b82f6] text-white' : 'bg-[#191f4a] text-slate-300'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 no-scrollbar">
          {txs.map((t) => {
            const isPositive = t.type === 'deposit' || t.type === 'win' || t.type === 'refund';
            return (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-xl bg-[#191f4a] border border-[#323b7a]/60 px-3 py-2.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase text-white">{t.type}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        t.status === 'completed'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : t.status === 'pending'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-gray-400">{t.note}</p>
                  <p className="text-[10px] font-mono text-gray-500">{t.reference_id}</p>
                </div>
                <span className={`text-xs font-extrabold tabular-nums ${isPositive ? 'text-emerald-400' : 'text-red-400'}`}>
                  {isPositive ? '+' : '-'}
                  {formatRupees(t.amount)}
                </span>
              </div>
            );
          })}
          {txs.length === 0 && <p className="py-8 text-center text-xs text-gray-500">No transactions found.</p>}
        </div>
      </div>
    </div>
  );
}
