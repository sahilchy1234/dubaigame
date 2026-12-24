import React, { useEffect, useRef, useState } from 'react';
import {
  RiWallet3Fill,
  RiRefreshLine,
  RiArrowDownCircleFill,
  RiArrowUpCircleFill,
  RiLock2Fill,
} from '@remixicon/react';
import { useApp } from '../context/AppContext';
import { formatRupees } from '../utils/api';
import { playTone } from '../utils/sound';

const WalletCard = React.memo(function WalletCard({ onOpenDeposit, onOpenWithdraw, onOpenLedger }) {
  const { user, wallet, refreshWallet, soundEnabled, notify } = useApp();
  const [spinning, setSpinning] = useState(false);
  const [bumped, setBumped] = useState(false);
  const prevBalRef = useRef(wallet?.balance);

  useEffect(() => {
    if (prevBalRef.current !== undefined && prevBalRef.current !== wallet?.balance) {
      setBumped(true);
      const t = setTimeout(() => setBumped(false), 450);
      prevBalRef.current = wallet?.balance;
      return () => clearTimeout(t);
    }
    prevBalRef.current = wallet?.balance;
  }, [wallet?.balance]);

  const handleRefresh = async () => {
    playTone('click', soundEnabled);
    setSpinning(true);
    await refreshWallet();
    setTimeout(() => setSpinning(false), 450);
    if (user) notify('Balance synced', 'success');
  };

  return (
    <div className="relative overflow-hidden rounded-xl bg-[#1b1d22] p-4">
      <img
        src="/images/hero-arena.jpg"
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
      />
      <div className="relative z-10">
        <div className="flex items-center justify-between">
          <div>
            <button
              type="button"
              onClick={onOpenLedger}
              className="flex items-center gap-1.5 text-xs font-medium text-gray-300 hover:text-emerald-400 transition"
            >
              <RiWallet3Fill className="h-4 w-4 text-emerald-400" />
              <span>Wallet Balance</span>
            </button>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`text-2xl font-black tracking-tight text-white tabular-nums inline-block ${
                  bumped ? 'animate-balance-bump' : ''
                }`}
              >
                {formatRupees(wallet?.balance || 0)}
              </span>
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh balance"
                className="rounded-full bg-white/10 p-1 text-gray-300 hover:bg-white/20 hover:text-white transition"
              >
                <RiRefreshLine className={`h-4 w-4 ${spinning ? 'animate-spin text-emerald-400' : ''}`} />
              </button>
            </div>
          </div>

          {wallet?.locked_balance > 0 ? (
            <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-right">
              <RiLock2Fill className="h-3.5 w-3.5 text-amber-400" />
              <div>
                <p className="text-[10px] text-amber-300 leading-none">Locked</p>
                <p className="mt-0.5 text-xs font-bold text-amber-200 tabular-nums">
                  {formatRupees(wallet.locked_balance)}
                </p>
              </div>
            </div>
          ) : user && wallet && wallet.can_play === false ? (
            <button
              type="button"
              onClick={onOpenDeposit}
              className="rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-right hover:bg-amber-500/25 transition"
            >
              <p className="text-[10px] font-bold text-amber-300 leading-none">Play Locked</p>
              <p className="mt-0.5 text-[10px] font-semibold text-amber-200">Deposit ₹999+</p>
            </button>
          ) : null}
        </div>

        <div className="mt-3.5 grid w-full grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenWithdraw();
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#e11d48] py-2.5 text-xs font-bold text-white hover:bg-[#be123c] active:scale-[0.98] transition"
          >
            <RiArrowUpCircleFill className="h-4 w-4" />
            <span>Withdraw</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playTone('click', soundEnabled);
              onOpenDeposit();
            }}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#16a34a] py-2.5 text-xs font-bold text-white hover:bg-[#15803d] active:scale-[0.98] transition"
          >
            <RiArrowDownCircleFill className="h-4 w-4" />
            <span>Deposit</span>
          </button>
        </div>
      </div>
    </div>
  );
});

export default WalletCard;
