import React, { useEffect, useState } from 'react';
import {
  RiArrowDownCircleFill,
  RiBankFill,
  RiQrCodeFill,
  RiAddCircleFill,
  RiCheckboxCircleFill,
  RiCloseCircleFill,
  RiTimeFill,
  RiWallet3Fill,
  RiRefreshLine,
  RiArrowRightSLine,
  RiFileList3Fill,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const WITHDRAW_PRESETS = [
  { val: 200, label: '200' },
  { val: 300, label: '300' },
  { val: 500, label: '500' },
  { val: 1000, label: '1K' },
  { val: 2000, label: '2K' },
  { val: 3000, label: '3K' },
  { val: 5000, label: '5K' },
  { val: 10000, label: '10K' },
];

export default function WalletPage({ onOpenDeposit, onOpenAuth, onPlayNow }) {
  const { user, wallet, setWallet, notify, refreshWallet, soundEnabled } = useApp();
  const [txs, setTxs] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [tab, setTab] = useState('withdraw'); // 'withdraw' | 'ledger'
  const [methodTab, setMethodTab] = useState('upi'); // 'upi' | 'bank'
  const [spinning, setSpinning] = useState(false);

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
      const [txRes, accRes] = await Promise.all([
        apiFetch(`/api/wallet/transactions?type=${filter}`),
        apiFetch('/api/wallet/accounts'),
      ]);
      setTxs(txRes.transactions || []);
      const accs = accRes.accounts || [];
      setAccounts(accs);
      if (accs.length > 0 && !selectedAccountId) {
        setSelectedAccountId(String(accs[0].id));
        setMethodTab(accs[0].method === 'bank' ? 'bank' : 'upi');
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, [user, filter, wallet?.balance]);

  const handleRefresh = async () => {
    playTone('click', soundEnabled);
    setSpinning(true);
    await refreshWallet();
    setTimeout(() => setSpinning(false), 450);
  };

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
      setMethodTab(data.account.method === 'bank' ? 'bank' : 'upi');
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

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-8 text-center space-y-3">
        <RiWallet3Fill className="mx-auto h-10 w-10 text-sky-400" />
        <p className="text-base font-bold text-white">Wallet &amp; Withdrawals</p>
        <p className="text-xs text-blue-200/80">Sign in to deposit, withdraw, and view your transaction history.</p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-xl bg-[#3b82f6] px-6 py-2.5 text-xs font-bold text-white"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const maxRupees = Math.floor((wallet?.balance || 0) / 100);
  const filteredAccounts = accounts.filter((a) => a.method === methodTab);
  const recentWithdrawals = txs.filter((t) => t.type === 'withdraw').slice(0, 5);
  const wagerPct =
    (wallet?.real_deposited || 0) > 0
      ? Math.min(100, Math.round(((wallet?.total_wagered || 0) / wallet.real_deposited) * 100))
      : wallet?.can_withdraw
      ? 100
      : 0;

  return (
    <div className="space-y-3.5 pb-4">
      {/* Sub-header matching Screenshot 2 */}
      <div className="flex items-center justify-between px-1">
        <h2 className="text-base font-extrabold text-white">
          {tab === 'withdraw' ? 'Withdraw' : 'Transaction History'}
        </h2>
        <button
          type="button"
          onClick={() => setTab(tab === 'withdraw' ? 'ledger' : 'withdraw')}
          className="text-xs font-semibold text-blue-300 hover:text-white transition"
        >
          {tab === 'withdraw' ? 'Withdrawal history' : 'Back to Withdraw'}
        </button>
      </div>

      {/* Visa-Style Gradient Blue Available Balance Card (Matching Screenshot 2) */}
      <div className="navy-card-grad relative overflow-hidden rounded-2xl p-4 shadow-lg border border-blue-400/20">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-100">
            <RiWallet3Fill className="h-4 w-4 text-amber-300" />
            <span>Available balance</span>
          </div>
          <button
            type="button"
            onClick={onOpenDeposit}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-400"
          >
            <RiArrowDownCircleFill className="h-3.5 w-3.5" />
            <span>Deposit</span>
          </button>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <span className="text-3xl font-black text-white tabular-nums">
            {formatRupees(wallet?.balance || 0)}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="rounded-full p-1 text-blue-100/80 hover:bg-white/10 hover:text-white transition"
          >
            <RiRefreshLine className={`h-4 w-4 ${spinning ? 'animate-spin text-emerald-300' : ''}`} />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <div className="h-5 w-7 rounded bg-white/25 border border-white/30" />
          <span className="font-mono text-xs tracking-widest text-blue-100/80">**** &nbsp;****</span>
        </div>
      </div>

      {tab === 'withdraw' ? (
        <div className="space-y-3.5">
          {/* Fast UPI Payment Callout Banner (Matching Screenshot 2) */}
          <div className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-[#2563eb] to-[#3b82f6] p-3.5 shadow">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#2563eb] font-black text-sm">
              UPI
            </div>
            <div>
              <p className="text-xs font-extrabold text-white">Fast Pay UPI</p>
              <p className="text-[11px] text-blue-100">Supports UPI &amp; Bank IMPS for fast payouts</p>
            </div>
          </div>

          {/* Method Selector Tiles (Matching Screenshot 2) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMethodTab('bank');
                const first = accounts.find((a) => a.method === 'bank');
                if (first) setSelectedAccountId(String(first.id));
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl py-3.5 border transition ${
                methodTab === 'bank'
                  ? 'bg-[#2c3880] border-blue-400 text-white'
                  : 'bg-[#252c64] border-[#323b7a] text-blue-200/70'
              }`}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
                <RiBankFill className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wide">Bank Card</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMethodTab('upi');
                const first = accounts.find((a) => a.method === 'upi');
                if (first) setSelectedAccountId(String(first.id));
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl py-3.5 border transition ${
                methodTab === 'upi'
                  ? 'bg-[#2c3880] border-blue-400 text-white'
                  : 'bg-[#252c64] border-[#323b7a] text-blue-200/70'
              }`}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#1e293b]">
                <RiQrCodeFill className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-bold uppercase tracking-wide">UPI</span>
            </button>
          </div>

          {/* Payout Account Picker / Add Form */}
          <div className="rounded-xl bg-[#252c64] border border-[#323b7a] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">
                {methodTab === 'upi' ? 'Saved UPI Accounts' : 'Saved Bank Cards'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewMethod(methodTab);
                  setShowAddAccount((s) => !s);
                }}
                className="flex items-center gap-1 text-xs font-bold text-sky-400 hover:underline"
              >
                <RiAddCircleFill className="h-4 w-4" />
                <span>{showAddAccount ? 'Cancel' : 'Add Account'}</span>
              </button>
            </div>

            {showAddAccount ? (
              <form onSubmit={handleAddAccount} className="space-y-2.5 rounded-xl bg-[#191f4a] p-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewMethod('upi')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                      newMethod === 'upi' ? 'bg-[#3b82f6] text-white' : 'bg-[#252c64] text-blue-200'
                    }`}
                  >
                    <RiQrCodeFill className="h-4 w-4" /> UPI ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewMethod('bank')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                      newMethod === 'bank' ? 'bg-[#3b82f6] text-white' : 'bg-[#252c64] text-blue-200'
                    }`}
                  >
                    <RiBankFill className="h-4 w-4" /> Bank Card
                  </button>
                </div>

                {newMethod === 'upi' ? (
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="Enter UPI ID (e.g. player@okaxis)"
                    className="w-full rounded-lg bg-[#252c64] px-3 py-2.5 text-xs text-white outline-none"
                  />
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      required
                      value={holderName}
                      onChange={(e) => setHolderName(e.target.value)}
                      placeholder="Account Holder Name"
                      className="w-full rounded-lg bg-[#252c64] px-3 py-2.5 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Bank Name"
                      className="w-full rounded-lg bg-[#252c64] px-3 py-2.5 text-xs text-white outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Account Number"
                        className="w-full rounded-lg bg-[#252c64] px-3 py-2.5 text-xs text-white outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={ifsc}
                        onChange={(e) => setIfsc(e.target.value)}
                        placeholder="IFSC Code"
                        className="w-full rounded-lg bg-[#252c64] px-3 py-2.5 text-xs text-white outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#3b82f6] py-2.5 text-xs font-bold text-white hover:bg-[#2563eb]"
                >
                  Save Account
                </button>
              </form>
            ) : filteredAccounts.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  setNewMethod(methodTab);
                  setShowAddAccount(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#191f4a] py-4 text-xs font-semibold text-blue-200 hover:text-white"
              >
                <RiAddCircleFill className="h-4 w-4 text-sky-400" />
                <span>Add a {methodTab === 'upi' ? 'UPI ID' : 'Bank Card'} to withdraw</span>
              </button>
            ) : (
              <div className="space-y-1.5">
                {filteredAccounts.map((acc) => {
                  const selected = String(acc.id) === selectedAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setSelectedAccountId(String(acc.id))}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                        selected ? 'bg-[#3b82f6]/20 ring-1 ring-blue-400' : 'bg-[#191f4a]'
                      }`}
                    >
                      <span className="text-xs font-bold text-white">{acc.label}</span>
                      {selected && <RiCheckboxCircleFill className="h-4 w-4 text-sky-400" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Transaction Rules / Wager Check Row (Matching Screenshot 2) */}
          <div className="rounded-xl bg-[#252c64] border border-[#323b7a] px-3.5 py-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-blue-100">
                <RiFileList3Fill className="h-4 w-4 text-sky-400" />
                <span>Need to bet before withdrawal</span>
              </span>
              {wallet?.can_withdraw === false ? (
                <button
                  type="button"
                  onClick={onPlayNow}
                  className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-300 hover:underline"
                >
                  Play Now <RiArrowRightSLine className="h-4 w-4" />
                </button>
              ) : (
                <span className="font-bold text-emerald-400">Completed</span>
              )}
            </div>

            {wallet?.can_withdraw === false && (
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#171c42]">
                  <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.max(4, wagerPct)}%` }} />
                </div>
                <p className="text-[11px] text-amber-200 tabular-nums">
                  {wallet.total_wagered === 0
                    ? 'Place at least one bet in WinGo before requesting a withdrawal.'
                    : `Bet ${formatRupees(wallet.remaining_wager || 0)} more (${formatRupees(wallet.total_wagered || 0)} / ${formatRupees(wallet.real_deposited || 0)})`}
                </p>
              </div>
            )}
          </div>

          {/* Withdraw Amount Card with White Pill Input (Matching Screenshot 2) */}
          <form
            onSubmit={handleWithdraw}
            className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-4 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-white">
              <RiWallet3Fill className="h-4 w-4 text-sky-400" />
              <span>Withdraw Amount</span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {WITHDRAW_PRESETS.map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => setWdAmount(p.val)}
                  className={`rounded-lg py-2 text-xs font-bold tabular-nums border transition ${
                    Number(wdAmount) === p.val
                      ? 'bg-[#3b82f6] border-blue-400 text-white'
                      : 'bg-[#191f4a] border-[#323b7a] text-blue-100 hover:border-blue-400/60'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* White Pill Input matching Screenshot 2 */}
            <div className="flex items-center rounded-full bg-white px-4 py-2.5 text-gray-900">
              <span className="text-base font-extrabold text-[#3b82f6] pr-2.5 border-r border-gray-300">₹</span>
              <input
                type="number"
                min={100}
                max={50000}
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className="flex-1 bg-transparent px-3 text-sm font-extrabold text-gray-900 outline-none tabular-nums"
                placeholder="0"
              />
              <button
                type="button"
                onClick={() => setWdAmount(Math.min(50000, Math.max(100, maxRupees)))}
                className="text-xs font-extrabold text-[#3b82f6] hover:underline"
              >
                All
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-rose-400 font-semibold">Withdrawable balance</span>
                <span className="text-rose-400 font-bold tabular-nums">{formatRupees(wallet?.balance || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-blue-200/80">Withdrawal amount received</span>
                <span className="text-amber-400 font-extrabold tabular-nums">
                  ₹{Number(wdAmount || 0).toLocaleString('en-IN')}.00
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || (wallet && wallet.can_withdraw === false)}
              className="w-full rounded-full bg-gradient-to-r from-[#3b82f6] to-[#2563eb] py-3 text-sm font-extrabold text-white shadow hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition"
            >
              {submitting ? 'Submitting...' : 'Withdraw'}
            </button>
          </form>

          {recentWithdrawals.length > 0 && (
            <div className="rounded-xl bg-[#252c64] border border-[#323b7a] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#323b7a]">
                <span className="text-xs font-bold text-blue-100">Recent Withdrawals</span>
              </div>
              <div className="divide-y divide-[#323b7a]">
                {recentWithdrawals.map((w) => (
                  <div key={w.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      {w.status === 'completed' ? (
                        <RiCheckboxCircleFill className="h-4 w-4 text-emerald-400" />
                      ) : w.status === 'pending' ? (
                        <RiTimeFill className="h-4 w-4 text-amber-400" />
                      ) : (
                        <RiCloseCircleFill className="h-4 w-4 text-rose-400" />
                      )}
                      <div>
                        <p className="font-semibold text-white">{w.note}</p>
                        <p className="text-[10px] font-mono text-blue-200/60">{w.reference_id}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-white tabular-nums">{formatRupees(w.amount)}</p>
                      <p className="text-[10px] capitalize text-blue-200/70">{w.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-[#252c64] border border-[#323b7a] overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#323b7a]">
            <span className="text-xs font-bold text-white">Transactions</span>
            <div className="flex gap-1">
              {['all', 'deposit', 'withdraw', 'bet', 'win'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                    filter === f ? 'bg-[#3b82f6] text-white' : 'text-blue-200/70 hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#323b7a] max-h-96 overflow-y-auto no-scrollbar">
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
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : t.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-blue-200/80">{t.note}</p>
                    <p className="text-[10px] font-mono text-blue-200/50">{t.reference_id}</p>
                  </div>
                  <span
                    className={`text-xs font-extrabold tabular-nums ${
                      isPositive ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {isPositive ? '+' : '-'}
                    {formatRupees(t.amount)}
                  </span>
                </div>
              );
            })}
            {txs.length === 0 && (
              <p className="py-8 text-center text-xs text-blue-200/60">No transactions found.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
