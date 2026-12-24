import React, { useCallback, useEffect, useState } from 'react';
import {
  RiTeamFill,
  RiFileCopyLine,
  RiCheckLine,
  RiShareForwardFill,
  RiCoinsFill,
  RiUserAddFill,
  RiCheckboxCircleFill,
  RiTimeFill,
  RiGiftFill,
} from '@remixicon/react';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

export default function ReferralPage({ onOpenAuth }) {
  const { user, setWallet, notify, soundEnabled } = useApp();
  const [refData, setRefData] = useState(null);
  const [tab, setTab] = useState('team'); // 'team' | 'commissions'
  const [copiedType, setCopiedType] = useState('');
  const [claiming, setClaiming] = useState(false);

  const loadReferral = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiFetch('/api/wallet/referral');
      setRefData(res.referral);
    } catch {
      // ignore transient
    }
  }, [user]);

  useEffect(() => {
    loadReferral();
  }, [loadReferral]);

  const refCode = refData?.referralCode || user?.referral_code || '';
  const inviteLink =
    typeof window !== 'undefined' && refCode ? `${window.location.origin}/?ref=${refCode}` : '';

  const copyText = (text, key) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedType(key);
    playTone('click', soundEnabled);
    notify(key === 'code' ? 'Referral code copied!' : 'Invite link copied!', 'success');
    setTimeout(() => setCopiedType(''), 1500);
  };

  const handleShare = async () => {
    if (!inviteLink) return;
    const shareText = `Join me on Dubai.Game! Sign up with my invite code ${refCode} and get ₹10 bonus: ${inviteLink}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Dubai.Game Invite', text: shareText, url: inviteLink });
        return;
      } catch {
        // fallback to WhatsApp
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const res = await apiFetch('/api/wallet/referral/claim', { method: 'POST' });
      setWallet(res.wallet);
      setRefData(res.referral);
      playTone('win', soundEnabled);
      notify(`Claimed ${formatRupees(res.claimedPaise)} to your wallet!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setClaiming(false);
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-8 text-center space-y-3">
        <RiTeamFill className="mx-auto h-10 w-10 text-amber-400" />
        <p className="text-base font-bold text-white">Dubai.Game Partner &amp; Referral Program</p>
        <p className="text-xs text-slate-300">
          Sign in to get your personal invite link, earn ₹50 per qualified invite, and 1.0% lifetime bet commissions.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-xl bg-[#3b82f6] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#2563eb]"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 pb-4">
      {/* Hero Commission Card */}
      <div className="relative overflow-hidden rounded-2xl bg-[#252c64] border border-[#323b7a]">
        <img
          src="/images/vip-banner.jpg"
          alt="Referral Partner"
          className="h-44 w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/65 to-black/30 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                <RiTeamFill className="h-3 w-3" /> Agent Program
              </span>
              <p className="mt-1.5 text-xs text-gray-300">Claimable Commission</p>
              <p className="text-2xl font-black text-emerald-400 tabular-nums">
                {formatRupees(refData?.claimablePaise || 0)}
              </p>
            </div>

            <button
              type="button"
              disabled={claiming || (refData?.claimablePaise || 0) < 100}
              onClick={handleClaim}
              className={`rounded-lg px-4 py-2 text-xs font-black transition ${
                (refData?.claimablePaise || 0) >= 100
                  ? 'bg-[#16a34a] text-white hover:bg-[#15803d]'
                  : 'bg-white/10 text-gray-400 cursor-not-allowed'
              }`}
            >
              {claiming ? 'Claiming...' : 'Claim'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-lg bg-black/50 p-2.5 text-center">
            <div>
              <p className="text-[10px] text-gray-400">Today Earned</p>
              <p className="text-xs font-extrabold text-amber-300 tabular-nums">
                {formatRupees(refData?.todayEarnedPaise || 0)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-gray-400">Total Earned</p>
              <p className="text-xs font-extrabold text-white tabular-nums">
                {formatRupees(refData?.totalEarnedPaise || 0)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Invite Code & Share Box */}
      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-white">Your Referral Code</span>
          <button
            type="button"
            onClick={() => copyText(refCode, 'code')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#191f4a] border border-[#323b7a] px-3 py-1.5 font-mono text-xs font-black text-amber-300"
          >
            <span>{refCode || '...'}</span>
            {copiedType === 'code' ? (
              <RiCheckLine className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <RiFileCopyLine className="h-3.5 w-3.5 text-gray-400" />
            )}
          </button>
        </div>

        <div className="rounded-lg bg-[#191f4a] border border-[#323b7a]/60 px-3 py-2 text-[11px] font-mono text-gray-300 truncate">
          {inviteLink}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => copyText(inviteLink, 'link')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1d2353] border border-[#323b7a] py-2.5 text-xs font-bold text-white hover:bg-[#2c3475]"
          >
            <RiFileCopyLine className="h-4 w-4 text-emerald-400" />
            <span>{copiedType === 'link' ? 'Copied!' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#3b82f6] py-2.5 text-xs font-bold text-white hover:bg-[#2563eb]"
          >
            <RiShareForwardFill className="h-4 w-4" />
            <span>Invite Friends</span>
          </button>
        </div>
      </div>

      {/* Team KPIs */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-3">
          <p className="text-[11px] text-slate-300">Direct Invites (L1)</p>
          <p className="mt-0.5 text-lg font-black text-white tabular-nums">{refData?.totalInvitedL1 || 0}</p>
        </div>
        <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-3">
          <p className="text-[11px] text-slate-300">Tier 2 Network (L2)</p>
          <p className="mt-0.5 text-lg font-black text-purple-300 tabular-nums">{refData?.totalInvitedL2 || 0}</p>
        </div>
        <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-3">
          <p className="text-[11px] text-slate-300">Qualified (₹999+)</p>
          <p className="mt-0.5 text-lg font-black text-emerald-400 tabular-nums">
            {refData?.qualifiedDepositors || 0}
          </p>
        </div>
        <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] p-3">
          <p className="text-[11px] text-slate-300">Team Wagered</p>
          <p className="mt-0.5 text-base font-black text-amber-300 tabular-nums">
            {formatRupees(refData?.teamWageredPaise || 0)}
          </p>
        </div>
      </div>

      {/* Commission Structure */}
      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#323b7a]">
          <span className="text-xs font-bold text-slate-200">How You Earn</span>
        </div>
        <div className="divide-y divide-[#323b7a] text-xs">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <RiGiftFill className="h-4 w-4 text-amber-400" />
              <div>
                <p className="font-bold text-white">First Deposit Bonus</p>
                <p className="text-[11px] text-gray-400">When your invite deposits ₹999+</p>
              </div>
            </div>
            <span className="font-black text-amber-300">+₹50.00</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <RiUserAddFill className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="font-bold text-white">Level 1 Bet Commission</p>
                <p className="text-[11px] text-gray-400">On every bet by direct invites</p>
              </div>
            </div>
            <span className="font-black text-emerald-400">1.00%</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <RiCoinsFill className="h-4 w-4 text-purple-400" />
              <div>
                <p className="font-bold text-white">Level 2 Bet Commission</p>
                <p className="text-[11px] text-gray-400">On bets by your invites&apos; friends</p>
              </div>
            </div>
            <span className="font-black text-purple-300">0.30%</span>
          </div>
        </div>
      </div>

      {/* Team & Commission History Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#252c64] border border-[#323b7a] p-1">
        <button
          type="button"
          onClick={() => setTab('team')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            tab === 'team' ? 'bg-[#3b82f6] text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          My Team ({refData?.invitedUsers?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setTab('commissions')}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            tab === 'commissions' ? 'bg-[#3b82f6] text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          Commissions ({refData?.recentCommissions?.length || 0})
        </button>
      </div>

      <div className="rounded-2xl bg-[#252c64] border border-[#323b7a] overflow-hidden">
        {tab === 'team' ? (
          (refData?.invitedUsers || []).length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-300">
              No invites yet. Share your link to start earning!
            </p>
          ) : (
            <div className="divide-y divide-[#323b7a]">
              {refData.invitedUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-white">@{u.username}</span>
                      {u.qualified ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                          <RiCheckboxCircleFill className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                          <RiTimeFill className="h-3 w-3" /> Pending ₹999
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 tabular-nums">
                      Wagered: {formatRupees(u.total_wagered)}
                    </p>
                  </div>
                  <span className="text-[10px] text-gray-500">
                    {new Date(u.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (refData?.recentCommissions || []).length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-300">No commissions earned yet.</p>
        ) : (
          <div className="divide-y divide-[#323b7a]">
            {refData.recentCommissions.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-white">@{c.from_username}</span>
                    <span className="rounded bg-[#191f4a] px-1.5 py-0.5 text-[9px] font-bold text-purple-300">
                      L{c.level}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {c.source_type === 'deposit_bonus' ? 'First Deposit' : 'Bet Rebate'}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 tabular-nums">
                    From {formatRupees(c.source_amount)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-extrabold text-emerald-400 tabular-nums">
                    +{formatRupees(c.commission_amount)}
                  </p>
                  <p className="text-[9px] text-gray-500">{c.claimed ? 'Claimed' : 'Unclaimed'}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
