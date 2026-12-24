import React from 'react';

export function getBallClass(num) {
  const n = Number(num);
  if (n === 0) return 'ball-red-violet';
  if (n === 5) return 'ball-green-violet';
  if ([1, 3, 7, 9].includes(n)) return 'ball-green';
  return 'ball-red';
}

export default function NumberBall({ num, size = 'md', onClick, selected = false, className = '' }) {
  const sizeClasses = {
    xs: 'w-6 h-6 text-xs',
    sm: 'w-7 h-7 text-xs',
    md: 'w-12 h-12 text-xl',
    lg: 'w-14 h-14 text-2xl',
  }[size];

  const innerRing = size === 'md' || size === 'lg' ? 'w-[72%] h-[72%]' : 'w-[76%] h-[76%]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative rounded-full flex items-center justify-center font-extrabold select-none transition-transform duration-150 ${
        onClick ? 'active:scale-90 hover:scale-110 cursor-pointer' : 'cursor-default'
      } ${sizeClasses} ${getBallClass(num)} ${selected ? 'ring-2 ring-yellow-300 scale-105' : ''} ${className}`}
    >
      <span
        className={`rounded-full bg-white/90 text-gray-900 flex items-center justify-center shadow-inner ${innerRing}`}
        style={{
          color:
            Number(num) === 0 || Number(num) === 5
              ? '#7e22ce'
              : [1, 3, 7, 9].includes(Number(num))
              ? '#059669'
              : '#dc2626',
        }}
      >
        {num}
      </span>
    </button>
  );
}
