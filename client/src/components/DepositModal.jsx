import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  RiCloseLine,
  RiQrCodeFill,
  RiFileCopyLine,
  RiCheckLine,
  RiDownload2Line,
  RiExternalLinkLine,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';
import { useEscapeClose } from '../utils/useModalDismiss';

const PRESET_AMOUNTS = [999, 1999, 2999, 4999, 9999, 19999];
const UPI_ID = 'choudhury07@fam';

export default function DepositModal({ onClose, onSuccess }) {
  const { setWallet, notify, soundEnabled, user } = useApp();
  const [amount, setAmount] = useState(999);
  const [referenceId, setReferenceId] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEscapeClose(onClose);

  const numericAmount = Math.max(999, Math.min(100000, Number(amount) || 0));
  const upiUri = `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('Dubai.Game')}&am=${numericAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('Dubai.Game Wallet Deposit')}`;

  useEffect(() => {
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
  }, [upiUri]);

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
          referenceId,
        }),
      });
      setWallet(data.wallet);
      playTone('win', soundEnabled);
      notify(`Deposit confirmed! ${formatRupees(Number(amount) * 100)} credited to your wallet.`, 'success');
      onSuccess?.();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const trimmedRef = referenceId.trim();
  const refValid = trimmedRef.length >= 6;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-[400px] overflow-y-auto no-scrollbar rounded-2xl bg-[#1d2353] border border-[#323b7a] animate-modal-pop">
        <div className="flex items-center justify-between bg-[#252c64] border-b border-[#323b7a] px-4 py-3">
          <div className="flex items-center gap-2">
            <RiQrCodeFill className="h-4 w-4 text-white" />
            <h3 className="text-sm font-extrabold text-white">UPI Deposit</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg bg-black/25 p-1 text-white">
            <RiCloseLine className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleDeposit} className="p-4 space-y-4">
          {/* Preset Amounts */}
          <div>
            <label className="text-xs font-semibold text-gray-300">Select Amount (₹999 – ₹1,00,000)</label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {PRESET_AMOUNTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmount(p)}
                  className={`rounded-lg py-2 text-xs font-bold tabular-nums transition ${
                    Number(amount) === p ? 'bg-[#3b82f6] text-white' : 'bg-[#191f4a] border border-[#323b7a]/60 text-slate-300 hover:bg-[#252c64]'
                  }`}
                >
                  ₹{p.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={999}
              max={100000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-2 w-full rounded-xl bg-[#191f4a] border border-[#323b7a] px-3 py-2.5 text-sm font-bold text-white outline-none tabular-nums"
              placeholder="Enter custom amount"
            />
          </div>

          {/* Real Scannable UPI QR Code */}
          <div className="rounded-xl bg-[#191f4a] border border-[#323b7a]/60 p-3.5 space-y-3">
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
                  className="inline-flex items-center gap-1 rounded-md bg-[#252c64] border border-[#323b7a] px-2.5 py-1 text-[11px] font-semibold text-gray-200 hover:text-white"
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

            <div className="flex items-center justify-between border-t border-[#323b7a] pt-2.5 text-xs">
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
              placeholder="Enter 12-digit UPI UTR (e.g. 435812904512)"
              className="w-full rounded-lg bg-[#1b1d22] px-3 py-2.5 text-xs text-white outline-none"
            />
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-gray-500">Find 12-digit UTR in your UPI payment receipt</span>
              <span className={refValid ? 'font-bold text-emerald-400' : 'text-amber-300'}>
                {refValid ? 'UTR ready' : `${trimmedRef.length}/6+ chars`}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#16a34a] py-3 text-sm font-bold text-white hover:bg-[#15803d] disabled:opacity-60 transition"
          >
            {submitting ? 'Confirming...' : `Confirm Deposit ₹${Number(amount || 0).toLocaleString('en-IN')}`}
          </button>
        </form>
      </div>
    </div>
  );
}
