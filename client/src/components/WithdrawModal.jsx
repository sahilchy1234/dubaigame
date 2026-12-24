import React, { useEffect, useState } from 'react';
import { X, Plus } from 'lucide-react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';
import { useEscapeClose } from '../utils/useModalDismiss';

export default function WithdrawModal({ onClose, onSuccess, onPlayNow }) {
  const { wallet, setWallet, notify, soundEnabled, user } = useApp();
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amount, setAmount] = useState(200);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newMethod, setNewMethod] = useState('upi');
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [holderName, setHolderName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEscapeClose(onClose);

  const loadAccounts = async () => {
    try {
      const data = await apiFetch('/api/wallet/accounts');
      setAccounts(data.accounts || []);
      if (data.accounts?.length > 0 && !selectedAccountId) {
        setSelectedAccountId(String(data.accounts[0].id));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) loadAccounts();
  }, [user]);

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
      setShowAddForm(false);
      setUpiId('');
      setBankName('');
      setAccountNumber('');
      setIfsc('');
      setHolderName('');
      notify('Payout account added', 'success');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleWithdraw = async (e) => {
    e.preventDefault();
    if (!selectedAccountId) {
      notify('Please add/select a payout account first', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amountInRupees: Number(amount),
          accountId: Number(selectedAccountId),
        }),
      });
      setWallet(data.wallet);
      playTone('bet', soundEnabled);
      notify('Withdrawal request submitted (funds locked for review)', 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const wagerPct =
    (wallet?.real_deposited || 0) > 0
      ? Math.min(100, Math.round(((wallet?.total_wagered || 0) / wallet.real_deposited) * 100))
      : wallet?.can_withdraw
      ? 100
      : 0;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-[400px] rounded-2xl bg-[#25282e] border border-white/10 shadow-2xl overflow-hidden animate-modal-pop">
        <div className="flex items-center justify-between bg-[#fb5b5b] px-4 py-3">
          <h3 className="text-base font-extrabold text-white">Withdraw Funds</h3>
          <button type="button" onClick={onClose} className="rounded-full bg-black/20 p-1 text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="rounded-xl bg-[#1c1e23] px-3 py-2.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">Available Balance</span>
              <span className="text-sm font-extrabold text-emerald-400">{formatRupees(wallet?.balance || 0)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-white/5 pt-1.5">
              <span className="text-gray-400">Need to bet before withdrawal</span>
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
          </div>

          {wallet && wallet.can_withdraw === false && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-2.5 text-xs text-amber-200 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-bold text-amber-300">Need to bet before withdrawal</p>
                <span className="text-[11px] font-bold text-amber-200 tabular-nums">{wagerPct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.max(4, wagerPct)}%` }} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px]">
                  {wallet.total_wagered === 0
                    ? 'Place at least one bet in WinGo.'
                    : `Bet ${formatRupees(wallet.remaining_wager || 0)} more (1x turnover).`}
                </p>
                {onPlayNow && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPlayNow();
                    }}
                    className="shrink-0 rounded-md bg-amber-400 px-2.5 py-1 text-[10px] font-black text-gray-950 hover:bg-amber-300"
                  >
                    Play Now
                  </button>
                )}
              </div>
            </div>
          )}

          {!showAddForm ? (
            <form onSubmit={handleWithdraw} className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-gray-300">Payout Account</label>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="flex items-center gap-1 text-xs font-bold text-emerald-400 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Account
                  </button>
                </div>

                {accounts.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="w-full rounded-xl border border-dashed border-white/20 py-3 text-xs text-gray-300 hover:border-emerald-400"
                  >
                    + Add UPI ID or Bank Account to withdraw
                  </button>
                ) : (
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full rounded-xl bg-[#1c1e23] px-3 py-2.5 text-xs font-semibold text-white outline-none border border-white/10"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-300">Withdraw Amount (₹100 – ₹50,000)</label>
                <input
                  type="number"
                  min={100}
                  max={50000}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1.5 w-full rounded-xl bg-[#1c1e23] px-3 py-2.5 text-sm font-bold text-white outline-none border border-white/10 focus:border-red-400"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || (wallet && wallet.can_withdraw === false)}
                className="w-full rounded-full bg-[#fb5b5b] py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? 'Submitting...' : `Withdraw ₹${Number(amount || 0).toLocaleString('en-IN')}`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAddAccount} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {['upi', 'bank'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setNewMethod(m)}
                    className={`rounded-lg py-2 text-xs font-bold uppercase ${
                      newMethod === m ? 'bg-emerald-500 text-white' : 'bg-[#1c1e23] text-gray-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {newMethod === 'upi' ? (
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="Enter UPI ID (e.g., player@okicici)"
                  className="w-full rounded-xl bg-[#1c1e23] px-3 py-2.5 text-xs text-white outline-none border border-white/10"
                />
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    required
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    placeholder="Account Holder Name"
                    className="w-full rounded-xl bg-[#1c1e23] px-3 py-2 text-xs text-white outline-none border border-white/10"
                  />
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank Name (e.g., HDFC Bank)"
                    className="w-full rounded-xl bg-[#1c1e23] px-3 py-2 text-xs text-white outline-none border border-white/10"
                  />
                  <input
                    type="text"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Account Number"
                    className="w-full rounded-xl bg-[#1c1e23] px-3 py-2 text-xs text-white outline-none border border-white/10"
                  />
                  <input
                    type="text"
                    required
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value)}
                    placeholder="IFSC Code"
                    className="w-full rounded-xl bg-[#1c1e23] px-3 py-2 text-xs text-white outline-none border border-white/10"
                  />
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="w-1/3 rounded-full bg-[#1c1e23] py-2.5 text-xs font-bold text-gray-300"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="w-2/3 rounded-full bg-emerald-500 py-2.5 text-xs font-extrabold text-white"
                >
                  Save Account
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
