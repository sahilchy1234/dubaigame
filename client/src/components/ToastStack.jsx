import React from 'react';
import { FaCircleCheck, FaCircleExclamation, FaCircleInfo, FaXmark } from 'react-icons/fa6';

const TOAST_STYLES = {
  success: {
    border: 'border-emerald-500/35',
    iconWrap: 'bg-emerald-500/15 text-emerald-400',
    bar: 'bg-emerald-400',
    label: 'Success',
    labelColor: 'text-emerald-400',
    Icon: FaCircleCheck,
  },
  error: {
    border: 'border-rose-500/40',
    iconWrap: 'bg-rose-500/15 text-rose-400',
    bar: 'bg-rose-400',
    label: 'Notice',
    labelColor: 'text-rose-400',
    Icon: FaCircleExclamation,
  },
  info: {
    border: 'border-[#2f3542]',
    iconWrap: 'bg-amber-500/15 text-amber-300',
    bar: 'bg-amber-400',
    label: 'Update',
    labelColor: 'text-amber-300',
    Icon: FaCircleInfo,
  },
};

export default function ToastStack({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="fixed top-14 left-1/2 z-[70] -translate-x-1/2 w-full max-w-[390px] px-3.5 space-y-2 pointer-events-none">
      {toasts.map((t) => {
        const style = TOAST_STYLES[t.type] || TOAST_STYLES.info;
        const Icon = style.Icon;
        return (
          <div
            key={t.id}
            role="status"
            onClick={() => onDismiss?.(t.id)}
            className={`pointer-events-auto relative overflow-hidden flex items-center gap-2.5 rounded-2xl bg-[#161920]/95 backdrop-blur-md border ${style.border} px-3 py-2.5 shadow-[0_12px_30px_rgba(0,0,0,0.55)] animate-toast-in cursor-pointer`}
          >
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.iconWrap}`}>
              <Icon className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1">
              <p className={`text-[10px] font-extrabold uppercase tracking-wider leading-none ${style.labelColor}`}>
                {style.label}
              </p>
              <p className="mt-1 text-xs font-semibold text-gray-100 leading-snug break-words">
                {t.message}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss?.(t.id);
              }}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-lg p-1 text-gray-500 hover:bg-white/10 hover:text-gray-200 transition"
            >
              <FaXmark className="h-3.5 w-3.5" />
            </button>

            <span
              className={`absolute bottom-0 left-0 h-[2px] ${style.bar} animate-toast-progress`}
            />
          </div>
        );
      })}
    </div>
  );
}
