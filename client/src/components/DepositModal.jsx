import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  RiCloseLine,
  RiQrCodeFill,
  RiBankFill,
  RiFileCopyLine,
  RiCheckLine,
  RiDownload2Line,
  RiExternalLinkLine,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

const PRESET_AMOUNTS = [200, 300, 500, 1000, 2000, 5000];
const UPI_ID = 'dubaigame.pay@okaxis';

export default function DepositModal({ onClose, onSuccess }) {
  const { setWallet, notify, soundEnabled, user } = useApp();
  const [method, setMethod] = useState('upi');
  const [amount, setAmount] = useState(500);
  const [referenceId, setReferenceId] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const numericAmount = Math.max(200, Math.min(100000, Number(amount) || 0));
  const upiUri = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('Dubai.Game')}&am=${numericAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Dubai.Game Wallet Deposit')}`;

  useEffect(() => {
    if (method !== 'upi') return;
    let cancelled = false;
    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [upiUri, method]);

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(UPI_ID);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `DubaiGame-UPI-${numericAmount}.png`;
    a.click();
  };

  const handleDeposit = async (e) => {
    e.preventDefault();
    if (!user) {
      notify('Please sign in first', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch('/api/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({
          amountInRupees: Number(amount),
          method,
          referenceId,
        }),
      });
      setWallet(data.wallet);
      playTone('win', soundEnabled);
      notify('Deposit submitted! Pending admin approval.', 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="max-h-[90vh] w-full max-w-[400px] overflow-y-auto no-scrollbar rounded-xl bg-[#1b1d22] border border-[#262930]">
        <div className="flex items-center justify-between bg-[#16a34a] px-4 py-3">
          <h3 className="text-sm font-extrabold text-white">Deposit Funds</h3>
          <button type="button" onClick={onClose} className="rounded-lg bg-black/25 p-1 text-white">
            <RiCloseLine className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleDeposit} className="p-4 space-y-4">
          {/* Payment Channels */}
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'upi', label: 'UPI / QR', icon: RiQrCodeFill },
              { key: 'bank', label: 'Bank IMPS', icon: RiBankFill },
            ].map((m) => {
              const Icon = m.icon;
              const active = method === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMethod(m.key)}
                  className={`flex flex-col items-center gap-1 rounded-lg py-2.5 text-xs font-bold transition ${
                    active ? 'bg-[#16a34a] text-white' : 'bg-[#121316] text-gray-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Preset Amounts */}
          <div>
            <label className="text-xs font-semibold text-gray-300">Select Amount (₹200 – ₹1,00,000)</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PRESET_AMOUNTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmount(p)}
                  className={`rounded-lg py-2 text-xs font-bold tabular-nums transition ${
                    Number(amount) === p ? 'bg-[#16a34a] text-white' : 'bg-[#121316] text-gray-300 hover:bg-[#262930]'
                  }`}
                >
                  ₹{p.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={200}
              max={100000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-2 w-full rounded-lg bg-[#121316] px-3 py-2.5 text-sm font-bold text-white outline-none tabular-nums"
              placeholder="Enter custom amount"
            />
          </div>

          {/* Real Scannable UPI QR Code */}
          {method === 'upi' && (
            <div className="rounded-xl bg-[#121316] p-3.5 space-y-3">
              <div className="flex flex-col items-center">
                <div className="rounded-lg bg-white p-2">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`UPI QR for ₹${numericAmount}`}
                      className="h-40 w-40 block"
                    />
                  ) : (
                    <div className="h-40 w-40 flex items-center justify-center text-xs text-gray-500">
                      Generating QR...
                    </div>
                  )}
                </div>
                <p className="mt-2 text-[11px] font-semibold text-gray-300">
                  Scan with GPay, PhonePe, Paytm or BHIM •{' '}
                  <span className="font-extrabold text-emerald-400 tabular-nums">
                    ₹{numericAmount.toLocaleString('en-IN')}
                  </span>
                </p>

                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    className="inline-flex items-center gap-1 rounded-md bg-[#262930] px-2.5 py-1 text-[11px] font-semibold text-gray-200 hover:text-white"
                  >
                    <RiDownload2Line className="h-3.5 w-3.5" /> Save QR
                  </button>
                  <a
                    href={upiUri}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    <RiExternalLinkLine className="h-3.5 w-3.5" /> Open UPI App
                  </a>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#262930] pt-2.5 text-xs">
                <span className="text-gray-400">UPI ID:</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="flex items-center gap-1 font-mono font-bold text-emerald-400"
                >
                  <span>{UPI_ID}</span>
                  {copied ? <RiCheckLine className="h-3.5 w-3.5" /> : <RiFileCopyLine className="h-3.5 w-3.5" />}
                </button>
              </div>

              <input
                type="text"
                required
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="Enter 12-digit UPI UTR / Ref Number"
                className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
              />
            </div>
          )}

          {method === 'bank' && (
            <div className="rounded-xl bg-[#121316] p-3 space-y-2 text-xs">
              <p className="text-gray-300">
                <span className="text-gray-400">A/C:</span> 50200084910234 •{' '}
                <span className="text-gray-400">IFSC:</span> HDFC0000240
              </p>
              <input
                type="text"
                required
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="Enter IMPS / NEFT Reference ID"
                className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#16a34a] py-3 text-sm font-bold text-white hover:bg-[#15803d] disabled:opacity-60 transition"
          >
            {submitting ? 'Processing...' : 'Submit Deposit Request'}
          </button>
        </form>
      </div>
    </div>
  );
}
