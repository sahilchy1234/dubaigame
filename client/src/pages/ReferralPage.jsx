import React, { useCallback, useEffect, useState } from 'react';
import {
  FcConferenceCall,
  FcDonate,
  FcApproval,
  FcAlarmClock,
} from 'react-icons/fc';
import {
  FaCopy,
  FaCheck,
  FaShareNodes,
  FaCoins,
  FaUserPlus,
  FaGift,
  FaTrophy,
  FaLock,
} from 'react-icons/fa6';
import { apiFetch, formatRupees } from '../utils/api';
import { useApp } from '../context/AppContext';
import { playTone } from '../utils/sound';

export default function ReferralPage({ onOpenAuth }) {
  const { user, setWallet, notify, soundEnabled } = useApp();
  const [refData, setRefData] = useState(null);
  const [tab, setTab] = useState('team'); // 'team' | 'commissions'
  const [copiedType, setCopiedType] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [claimingMs, setClaimingMs] = useState(null);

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
    const shareText = `Join me on Dubai.Game! Sign up with my invite code ${refCode} and get ₹100 bonus: ${inviteLink}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Dubai.Game Invite (₹100 Bonus)', text: shareText, url: inviteLink });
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

  const handleClaimMilestone = async (targetCount) => {
    setClaimingMs(targetCount);
    try {
      const res = await apiFetch('/api/wallet/referral/claim-milestone', {
        method: 'POST',
        body: JSON.stringify({ targetCount }),
      });
      setWallet(res.wallet);
      setRefData(res.referral);
      playTone('win', soundEnabled);
      notify(`Unlocked milestone bonus: +${formatRupees(res.claimedPaise)}!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setClaimingMs(null);
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl bg-[#1b1d22] p-8 text-center space-y-3">
        <FcConferenceCall className="mx-auto h-12 w-12" />
        <p className="text-base font-bold text-white">Dubai.Game Partner &amp; Referral Program</p>
        <p className="text-xs text-gray-400">
          Sign in to get your personal invite link, earn ₹500 per qualified invite, up to ₹20,000 milestone bonuses, and 5.0% lifetime bet commissions.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="rounded-lg bg-[#16a34a] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#15803d]"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const milestones = refData?.milestones || [
    { count: 3, rewardPaise: 100000, unlocked: false, claimed: false },
    { count: 5, rewardPaise: 250000, unlocked: false, claimed: false },
    { count: 10, rewardPaise: 600000, unlocked: false, claimed: false },
    { count: 25, rewardPaise: 2000000, unlocked: false, claimed: false },
  ];

  return (
    <div className="space-y-3.5 pb-4">
      {/* Hero Commission Card */}
      <div className="relative overflow-hidden rounded-xl bg-[#1b1d22]">
        <img
          src="/images/vip-banner.jpg"
          alt="Referral Partner"
          className="h-44 w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/65 to-black/30 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                <FcDonate className="h-3.5 w-3.5" /> High-Bonus Agent Program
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
      <div className="rounded-xl bg-[#1b1d22] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-white">Your Referral Code (Friend gets ₹100)</span>
          <button
            type="button"
            onClick={() => copyText(refCode, 'code')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#121316] px-3 py-1.5 font-mono text-xs font-black text-amber-300"
          >
            <span>{refCode || '...'}</span>
            {copiedType === 'code' ? (
              <FaCheck className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <FaCopy className="h-3.5 w-3.5 text-gray-400" />
            )}
          </button>
        </div>

        <div className="rounded-lg bg-[#121316] px-3 py-2 text-[11px] font-mono text-gray-300 truncate">
          {inviteLink}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => copyText(inviteLink, 'link')}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#262930] py-2.5 text-xs font-bold text-white hover:bg-[#32363f]"
          >
            <FaCopy className="h-3.5 w-3.5 text-emerald-400" />
            <span>{copiedType === 'link' ? 'Copied!' : 'Copy Link'}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#16a34a] py-2.5 text-xs font-bold text-white hover:bg-[#15803d]"
          >
            <FaShareNodes className="h-3.5 w-3.5" />
            <span>Invite Friends</span>
          </button>
        </div>
      </div>

      {/* Team KPIs */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-[#1b1d22] p-3">
          <p className="text-[11px] text-gray-400">Direct Invites (L1)</p>
          <p className="mt-0.5 text-lg font-black text-white tabular-nums">{refData?.totalInvitedL1 || 0}</p>
        </div>
        <div className="rounded-xl bg-[#1b1d22] p-3">
          <p className="text-[11px] text-gray-400">Tier 2 Network (L2)</p>
          <p className="mt-0.5 text-lg font-black text-purple-300 tabular-nums">{refData?.totalInvitedL2 || 0}</p>
        </div>
        <div className="rounded-xl bg-[#1b1d22] p-3">
          <p className="text-[11px] text-gray-400">Qualified (₹999+)</p>
          <p className="mt-0.5 text-lg font-black text-emerald-400 tabular-nums">
            {refData?.qualifiedDepositors || 0}
          </p>
        </div>
        <div className="rounded-xl bg-[#1b1d22] p-3">
          <p className="text-[11px] text-gray-400">Team Wagered</p>
          <p className="mt-0.5 text-base font-black text-amber-300 tabular-nums">
            {formatRupees(refData?.teamWageredPaise || 0)}
          </p>
        </div>
      </div>

      {/* Agent Invite Milestones */}
      <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#262930]">
          <span className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <FaTrophy className="h-3.5 w-3.5" /> Agent Invite Milestones
          </span>
          <span className="text-[10px] font-semibold text-gray-400">
            {refData?.qualifiedDepositors || 0} Qualified
          </span>
        </div>
        <div className="divide-y divide-[#262930]">
          {milestones.map((m) => (
            <div key={m.count} className="flex items-center justify-between px-4 py-3 text-xs">
              <div>
                <p className="font-bold text-white">Invite {m.count} Qualified Friends</p>
                <p className="text-[11px] text-emerald-400 font-bold tabular-nums">
                  +{formatRupees(m.rewardPaise)} Cash Bonus
                </p>
              </div>
              {m.claimed ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-400">
                  <FcApproval className="h-3.5 w-3.5" /> Claimed
                </span>
              ) : m.unlocked ? (
                <button
                  type="button"
                  disabled={claimingMs === m.count}
                  onClick={() => handleClaimMilestone(m.count)}
                  className="rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-black text-gray-950 hover:bg-amber-300 transition"
                >
                  {claimingMs === m.count ? '...' : 'Claim'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#121316] px-2.5 py-1.5 text-[11px] font-bold text-gray-400 tabular-nums">
                  <FaLock className="h-3 w-3" /> {refData?.qualifiedDepositors || 0}/{m.count}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Commission Structure */}
      <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#262930]">
          <span className="text-xs font-bold text-gray-300">High-Reward Commission Rates</span>
        </div>
        <div className="divide-y divide-[#262930] text-xs">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <FaGift className="h-4 w-4 text-amber-400" />
              <div>
                <p className="font-bold text-white">Direct Deposit Bonus (L1)</p>
                <p className="text-[11px] text-gray-400">When your invite deposits ₹999+ (Friend gets ₹100!)</p>
              </div>
            </div>
            <span className="font-black text-amber-300">+₹500.00</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <FcDonate className="h-4 w-4" />
              <div>
                <p className="font-bold text-white">Network Deposit Bonus (L2)</p>
                <p className="text-[11px] text-gray-400">When your invite&apos;s friend deposits ₹999+</p>
              </div>
            </div>
            <span className="font-black text-emerald-400">+₹150.00</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <FaUserPlus className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="font-bold text-white">Level 1 Bet Commission</p>
                <p className="text-[11px] text-gray-400">On every bet by direct invites</p>
              </div>
            </div>
            <span className="font-black text-emerald-400">5.00%</span>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2.5">
              <FaCoins className="h-4 w-4 text-purple-400" />
              <div>
                <p className="font-bold text-white">Level 2 Bet Commission</p>
                <p className="text-[11px] text-gray-400">On bets by your invites&apos; friends</p>
              </div>
            </div>
            <span className="font-black text-purple-300">2.00%</span>
          </div>
        </div>
      </div>

      {/* Team & Commission History Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#1b1d22] p-1">
        <button
          type="button"
          onClick={() => setTab('team')}
          className={`rounded-lg py-2 text-xs font-bold transition ${
            tab === 'team' ? 'bg-[#16a34a] text-white' : 'text-gray-400 hover:text-white'
          }`}
        >
          My Team ({refData?.invitedUsers?.length || 0})
        </button>
        <button
          type="button"
          onClick={() => setTab('commissions')}
          className={`rounded-lg py-2 text-xs font-bold transition ${
            tab === 'commissions' ? 'bg-[#16a34a] text-white' : 'text-gray-400 hover:text-white'
          }`}
        >
          Commissions ({refData?.recentCommissions?.length || 0})
        </button>
      </div>

      <div className="rounded-xl bg-[#1b1d22] overflow-hidden">
        {tab === 'team' ? (
          (refData?.invitedUsers || []).length === 0 ? (
            <p className="py-8 text-center text-xs text-gray-500">
              No invites yet. Share your link to start earning!
            </p>
          ) : (
            <div className="divide-y divide-[#262930]">
              {refData.invitedUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-white">@{u.username}</span>
                      {u.qualified ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                          <FcApproval className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                          <FcAlarmClock className="h-3 w-3" /> Pending ₹999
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
          <p className="py-8 text-center text-xs text-gray-500">No commissions earned yet.</p>
        ) : (
          <div className="divide-y divide-[#262930]">
            {refData.recentCommissions.map((c) => (
              <div key={c.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-white">@{c.from_username}</span>
                    <span className="rounded bg-[#262930] px-1.5 py-0.5 text-[9px] font-bold text-purple-300">
                      L{c.level}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {c.source_type === 'deposit_bonus'
                        ? 'Deposit Bonus'
                        : c.source_type === 'milestone'
                        ? `Milestone (${c.source_amount} invites)`
                        : 'Bet Rebate'}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 tabular-nums">
                    From {c.source_type === 'milestone' ? `${c.source_amount} friends` : formatRupees(c.source_amount)}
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
