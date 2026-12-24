import React from 'react';

export function UpiLogo({ className = 'h-5 w-auto' }) {
  return (
    <svg viewBox="0 0 88 32" className={className} aria-label="UPI">
      <rect width="88" height="32" rx="6" fill="#ffffff" />
      <text
        x="11"
        y="22.5"
        fontFamily="Inter, system-ui, sans-serif"
        fontWeight="900"
        fontSize="17"
        letterSpacing="-0.5"
        fill="#1e293b"
      >
        UPI
      </text>
      <polygon points="56,7 66,16 56,25 60,16" fill="#ea580c" />
      <polygon points="65,7 75,16 65,25 69,16" fill="#16a34a" />
    </svg>
  );
}
