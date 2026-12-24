import React, { useEffect, useState } from 'react';
import {
  RiArrowDownCircleFill,
  RiArrowUpCircleFill,
  RiBankFill,
  RiQrCodeFill,
  RiShieldCheckFill,
  RiAddCircleFill,
  RiCheckboxCircleFill,
  RiCloseCircleFill,
  RiTimeFill,
  RiWallet3Fill,
  RiFileList3Fill,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const WITHDRAW_PRESETS = [200, 500, 1000, 2000, 5000];

export default function WalletPage({ onOpenDeposit, onOpenAuth, onPlayNow }) {
  const { user, wallet, setWallet, notify, refreshWallet, soundEnabled } = useApp();
  const [stats, setStats] = useState(null);
  const [txs, setTxs] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [tab, setTab] = useState('withdraw'); // 'withdraw' | 'ledger'

  // Inline Withdraw state
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [wdAmount, setWdAmount] = useState(500);
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newMethod, setNewMethod] = useState('upi');
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [holderName, setHolderName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    if (!user) return;
    try {
      const [statsRes, txRes, accRes] = await Promise.all([
        apiFetch('/api/wallet/stats'),
        apiFetch(`/api/wallet/transactions?type=${filter}`),
        apiFetch('/api/wallet/accounts'),
      ]);
      setStats(statsRes.stats);
      setTxs(txRes.transactions || []);
      const accs = accRes.accounts || [];
      setAccounts(accs);
      if (accs.length > 0 && !selectedAccountId) {
        setSelectedAccountId(String(accs[0].id));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, [user, filter, wallet?.balance]);

  const handleAddAccount = async (e) => {
    e.preventDefault();
    try {
      const data = await apiFetch('/api/wallet/accounts', {
        method: 'POST',
        body: JSON.stringify({
          method: newMethod,
          upiId,
          bankName,
          accountNumber,
          ifsc,
          holderName,
        }),
      });
      setAccounts((prev) => [data.account, ...prev]);
      setSelectedAccountId(String(data.account.id));
      setShowAddAccount(false);
      setUpiId('');
      setBankName('');
      setAccountNumber('');
      setIfsc('');
      setHolderName('');
      notify('Payout account saved', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    if (!selectedAccountId) {
      notify('Please add or select a payout account first', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amountInRupees: Number(wdAmount),
          accountId: Number(selectedAccountId),
        }),
      });
      setWallet(data.wallet);
      playTone('bet', soundEnabled);
      notify('Withdrawal request submitted for verification', 'success');
      loadData();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminAction = async (id, action) => {
    try {
      await apiFetch(`/api/admin/transactions/${id}/${action}`, { method: 'POST' });
      notify(`Transaction ${action}d`, 'success');
      loadData();
      refreshWallet();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl bg-[#1b1d22] p-8 text-center space-y-3">
        <RiWallet3Fill className="mx-auto h-10 w-10 text-emerald-400" />
        <p className="text-base font-bold text-white">Wallet &amp; Withdrawals</p>
        <p className="text-xs text-gray-400">Sign in to deposit, withdraw, and view your transaction history.</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-lg bg-[#16a34a] px-6 py-2.5 text-xs font-bold text-white"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const maxRupees = Math.floor((wallet?.balance || 0) / 100);
  const recentWithdrawals = txs.filter((t) => t.type === 'withdraw').slice(0, 5);

  return (
    <div className="space-y-3.5">
      {/* Graphic Wallet Overview Card */}
      <div className="relative overflow-hidden rounded-xl bg-[#1b1d22] p-4">
        <img
          src="/images/room-1m.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
        />
        <div className="relative z-10">
          <div className="flex items-center justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-xs text-gray-300">
                <RiWallet3Fill className="h-4 w-4 text-emerald-400" />
                <span>Withdrawable Balance</span>
              </p>
              <p className="mt-1 text-3xl font-black text-white tabular-nums">
                {formatRupees(wallet?.balance || 0)}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDeposit}
              className="flex items-center gap-1.5 rounded-lg bg-[#16a34a] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803d]"
            >
              <RiArrowDownCircleFill className="h-4 w-4" />
              <span>Deposit</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-black/45 p-2.5 text-center">
            <div>
              <p className="text-[10px] text-gray-400">Deposited</p>
              <p className="text-xs font-bold text-white tabular-nums">{formatRupees(stats?.total_deposited || 0)}</p>
            </div>
            <div>
              <p className="text-[10px] text-gray-400">Total Won</p>
              <p className="text-xs font-bold text-emerald-400 tabular-nums">{formatRupees(stats?.total_won || 0)}</p>
            </div>
            <div>
              <p className="text-[10px] text-gray-400">In Review</p>
              <p className="text-xs font-bold text-amber-400 tabular-nums">{formatRupees(wallet?.locked_balance || 0)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Wallet Sub-Navigation */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#1b1d22] p-1.5">
        <button
          type="button"
          onClick={() => setTab('withdraw')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
            tab === 'withdraw' ? 'bg-[#e11d48] text-white' : 'text-gray-400 hover:text-white'
          }`}
        >
          <RiArrowUpCircleFill className="h-4 w-4" />
          <span>Withdraw</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('ledger')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
            tab === 'ledger' ? 'bg-[#16a34a] text-white' : 'text-gray-400 hover:text-white'
          }`}
        >
          <RiFileList3Fill className="h-4 w-4" />
          <span>All History</span>
        </button>
      </div>

      {/* Redesigned Withdraw Page */}
      {tab === 'withdraw' && (
        <div className="space-y-3.5">
          <div className="rounded-xl bg-[#1b1d22] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Select Payout Account</h3>
              <button
                type="button"
                onClick={() => setShowAddAccount((s) => !s)}
                className="flex items-center gap-1 text-xs font-bold text-emerald-400 hover:underline"
              >
                <RiAddCircleFill className="h-4 w-4" />
                <span>{showAddAccount ? 'Cancel' : 'Add Account'}</span>
              </button>
            </div>

            {showAddAccount ? (
              <form onSubmit={handleAddAccount} className="space-y-3 rounded-xl bg-[#121316] p-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewMethod('upi')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                      newMethod === 'upi' ? 'bg-[#16a34a] text-white' : 'bg-[#1b1d22] text-gray-400'
                    }`}
                  >
                    <RiQrCodeFill className="h-4 w-4" /> UPI ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewMethod('bank')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                      newMethod === 'bank' ? 'bg-[#16a34a] text-white' : 'bg-[#1b1d22] text-gray-400'
                    }`}
                  >
                    <RiBankFill className="h-4 w-4" /> Bank IMPS
                  </button>
                </div>

                {newMethod === 'upi' ? (
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="Enter UPI ID (e.g. player@okaxis)"
                    className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
                  />
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      value={holderName}
                      onChange={(e) => setHolderName(e.target.value)}
                      placeholder="Account Holder Name"
                      className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Bank Name (e.g. HDFC / SBI)"
                      className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Account Number"
                        className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={ifsc}
                        onChange={(e) => setIfsc(e.target.value)}
                        placeholder="IFSC Code"
                        className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#16a34a] py-2.5 text-xs font-bold text-white hover:bg-[#15803d]"
                >
                  Save Payout Account
                </button>
              </form>
            ) : accounts.length === 0 ? (
              <button
                type="button"
                onClick={() => setShowAddAccount(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#121316] py-5 text-xs font-semibold text-gray-300 hover:text-emerald-400"
              >
                <RiAddCircleFill className="h-4 w-4 text-emerald-400" />
                <span>Add your UPI ID or Bank Account to withdraw</span>
              </button>
            ) : (
              <div className="space-y-2">
                {accounts.map((acc) => {
                  const selected = String(acc.id) === selectedAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setSelectedAccountId(String(acc.id))}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition ${
                        selected ? 'bg-emerald-500/15 ring-1 ring-emerald-500' : 'bg-[#121316] hover:bg-[#16181d]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-emerald-400">
                          {acc.method === 'upi' ? <RiQrCodeFill className="h-4 w-4" /> : <RiBankFill className="h-4 w-4" />}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white">{acc.label}</p>
                          <p className="text-[10px] uppercase text-gray-400">{acc.method}</p>
                        </div>
                      </div>
                      {selected && <RiCheckboxCircleFill className="h-4 w-4 text-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Amount Selector */}
            <form onSubmit={handleWithdraw} className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-gray-300">Withdrawal Amount</label>
                <button
                  type="button"
                  onClick={() => setWdAmount(Math.min(50000, Math.max(100, maxRupees)))}
                  className="text-[11px] font-bold text-emerald-400 hover:underline"
                >
                  MAX (₹{maxRupees.toLocaleString('en-IN')})
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {WITHDRAW_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setWdAmount(p)}
                    className={`rounded-lg py-2 text-xs font-bold tabular-nums transition ${
                      Number(wdAmount) === p ? 'bg-[#e11d48] text-white' : 'bg-[#121316] text-gray-300 hover:bg-[#262930]'
                    }`}
                  >
                    ₹{p}
                  </button>
                ))}
              </div>

              <input
                type="number"
                min={100}
                max={50000}
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className="w-full rounded-xl bg-[#121316] px-3.5 py-3 text-base font-extrabold text-white outline-none tabular-nums"
                placeholder="Enter amount (₹100 – ₹50,000)"
              />

              {/* Fee, Wager & Net Receive Summary */}
              <div className="rounded-xl bg-[#121316] p-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-gray-400">
                  <span>Need to bet before withdrawal</span>
                  {wallet?.can_withdraw === false ? (
                    <span className="font-bold text-amber-300 tabular-nums">
                      {wallet.total_wagered === 0
                        ? `Bet ${formatRupees(Math.max(100, wallet.remaining_wager || 0))} required`
                        : `${formatRupees(wallet.remaining_wager || 0)} left`}
                    </span>
                  ) : (
                    <span className="font-bold text-emerald-400">Completed</span>
                  )}
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Processing Fee</span>
                  <span className="font-semibold text-emerald-400">₹0.00 (Free)</span>
                </div>
                <div className="flex justify-between text-gray-200 font-bold">
                  <span>You Will Receive</span>
                  <span className="text-white tabular-nums">₹{Number(wdAmount || 0).toLocaleString('en-IN')}.00</span>
                </div>
              </div>

              {wallet && wallet.can_withdraw === false && (() => {
                const wagerPct =
                  (wallet.real_deposited || 0) > 0
                    ? Math.min(100, Math.round(((wallet.total_wagered || 0) / wallet.real_deposited) * 100))
                    : 0;
                return (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-2.5 text-xs text-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-amber-300">Need to bet before withdrawal</p>
                      <span className="text-[11px] font-bold text-amber-200 tabular-nums">
                        {formatRupees(wallet.total_wagered || 0)} / {formatRupees(wallet.real_deposited || 0)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                      <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.max(4, wagerPct)}%` }} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px]">
                        {wallet.total_wagered === 0
                          ? 'Place at least one bet in WinGo before requesting a withdrawal.'
                          : `Bet ${formatRupees(wallet.remaining_wager || 0)} more to unlock withdrawals (1x deposit turnover).`}
                      </p>
                      {onPlayNow && (
                        <button
                          type="button"
                          onClick={onPlayNow}
                          className="shrink-0 rounded-md bg-amber-400 px-2.5 py-1 text-[10px] font-black text-gray-950 hover:bg-amber-300"
                        >
                          Play Now
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              <button
                type="submit"
                disabled={submitting || (wallet && wallet.can_withdraw === false)}
                className="w-full rounded-lg bg-[#e11d48] py-3 text-sm font-bold text-white hover:bg-[#be123c] disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {submitting ? 'Submitting...' : `Withdraw ₹${Number(wdAmount || 0).toLocaleString('en-IN')}`}
              </button>
            </form>
          </div>

          {/* Recent Withdrawals Status */}
          {recentWithdrawals.length > 0 && (
            <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#262930]">
                <span className="text-xs font-bold text-gray-300">Recent Withdrawals</span>
              </div>
              <div className="divide-y divide-[#262930]">
                {recentWithdrawals.map((w) => (
                  <div key={w.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      {w.status === 'completed' ? (
                        <RiCheckboxCircleFill className="h-4 w-4 text-emerald-400" />
                      ) : w.status === 'pending' ? (
                        <RiTimeFill className="h-4 w-4 text-amber-400" />
                      ) : (
                        <RiCloseCircleFill className="h-4 w-4 text-red-400" />
                      )}
                      <div>
                        <p className="font-semibold text-gray-200">{w.note}</p>
                        <p className="text-[10px] font-mono text-gray-500">{w.reference_id}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-white tabular-nums">{formatRupees(w.amount)}</p>
                      <p className="text-[10px] capitalize text-gray-400">{w.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full Transaction Ledger */}
      {tab === 'ledger' && (
        <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#262930]">
            <span className="text-xs font-bold text-gray-300">Transactions</span>
            <div className="flex gap-1">
              {['all', 'deposit', 'withdraw', 'bet', 'win'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                    filter === f ? 'bg-[#16a34a] text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#262930] max-h-96 overflow-y-auto no-scrollbar">
            {txs.map((t) => {
              const isPositive = t.type === 'deposit' || t.type === 'win' || t.type === 'refund';
              return (
                <div key={t.id} className="flex items-center justify-between px-3.5 py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase text-white">{t.type}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          t.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : t.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-red-500/15 text-red-400'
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
      )}
    </div>
  );
}
