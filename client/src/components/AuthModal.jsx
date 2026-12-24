import React, { useState } from 'react';
import { RiCloseLine } from '@remixicon/react';
import { apiFetch } from '../utils/api';
import { useApp } from '../context/AppContext';
import { useEscapeClose } from '../utils/useModalDismiss';

export default function AuthModal({ onClose }) {
  const { loginSuccess, notify } = useApp();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(() => localStorage.getItem('dubaigame_ref') || '');
  const [loading, setLoading] = useState(false);

  useEscapeClose(onClose);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { identifier: username, password }
          : { username, contact, password, referralCode: referralCode.trim() || undefined };
      const data = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(body) });
      if (mode === 'register') localStorage.removeItem('dubaigame_ref');
      loginSuccess(data);
      notify(`Welcome, ${data.user.username}!`, 'success');
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-[390px] rounded-2xl bg-[#1d2353] border border-[#323b7a] overflow-hidden animate-modal-pop">
        <div className="flex items-center justify-between bg-[#252c64] border-b border-[#323b7a] px-4 py-3">
          <h3 className="text-sm font-extrabold text-white">
            {mode === 'login' ? 'Sign In to Dubai.Game' : 'Create Account (₹10 Bonus)'}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg bg-black/25 p-1 text-white">
            <RiCloseLine className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={mode === 'login' ? 'Username or Email/Phone' : 'Username (min 3 chars)'}
              className="w-full rounded-xl bg-[#191f4a] border border-[#323b7a] px-3 py-2.5 text-xs text-white outline-none"
            />
            {mode === 'register' && (
              <input
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Email or Phone Number"
                className="w-full rounded-xl bg-[#191f4a] border border-[#323b7a] px-3 py-2.5 text-xs text-white outline-none"
              />
            )}
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="w-full rounded-xl bg-[#191f4a] border border-[#323b7a] px-3 py-2.5 text-xs text-white outline-none"
            />
            {mode === 'register' && (
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="Invite / Referral Code (Optional)"
                className="w-full rounded-xl bg-[#191f4a] border border-[#323b7a] px-3 py-2.5 text-xs font-mono text-amber-300 outline-none"
              />
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#3b82f6] py-2.5 text-sm font-bold text-white hover:bg-[#2563eb] disabled:opacity-60"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Register & Claim ₹10'}
            </button>
          </form>

          <p className="text-center text-xs text-gray-400">
            {mode === 'login' ? "Don't have an account? " : 'Already registered? '}
            {mode === 'register' && (
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="Invite / Referral Code (Optional)"
                className="w-full rounded-lg bg-[#121316] px-3 py-2.5 text-xs font-mono text-amber-300 outline-none"
              />
            )}
            <button
              type="button"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              className="font-bold text-emerald-400 hover:underline"
            >
              {mode === 'login' ? 'Register' : 'Sign In'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
