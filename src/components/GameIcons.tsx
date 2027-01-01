import React from 'react';
import type { EmployeeBubble } from '../game/types';

export function TitleLogoSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 540 230"
      className={className}
      role="img"
      aria-label="Universal Business Empire: Build, Manage, Grow"
    >
      <defs>
        <linearGradient id="ubeGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id="ubeBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#dbeafe" />
          <stop offset="100%" stopColor="#93c5fd" />
        </linearGradient>
        <filter id="ubeDrop" x="-10%" y="-10%" width="125%" height="135%">
          <feDropShadow dx="0" dy="6" stdDeviation="3" floodColor="#1e3a8a" floodOpacity="0.65" />
        </filter>
      </defs>

      {/* Royal Crown */}
      <g transform="translate(226, 8)" filter="url(#ubeDrop)">
        <path
          d="M10 46 L4 14 L28 30 L44 6 L60 30 L84 14 L78 46 Z"
          fill="url(#ubeGold)"
          stroke="#1e3a8a"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <circle cx="4" cy="12" r="5" fill="#fef08a" stroke="#1e3a8a" strokeWidth="3" />
        <circle cx="44" cy="6" r="6" fill="#fef08a" stroke="#1e3a8a" strokeWidth="3" />
        <circle cx="84" cy="12" r="5" fill="#fef08a" stroke="#1e3a8a" strokeWidth="3" />
        <rect x="12" y="42" width="64" height="10" rx="5" fill="#f59e0b" stroke="#1e3a8a" strokeWidth="4" />
      </g>

      {/* Wordmark */}
      <g filter="url(#ubeDrop)" textAnchor="middle" fontFamily="'Fredoka', sans-serif" fontWeight="700">
        <text
          x="270"
          y="98"
          fontSize="50"
          fill="url(#ubeBlue)"
          stroke="#1e3a8a"
          strokeWidth="12"
          paintOrder="stroke fill"
        >
          Universal
        </text>
        <text
          x="270"
          y="148"
          fontSize="54"
          fill="url(#ubeGold)"
          stroke="#1e3a8a"
          strokeWidth="12"
          paintOrder="stroke fill"
        >
          Business Empire
        </text>
      </g>

      {/* Subtitle Ribbon */}
      <g transform="translate(115, 168)">
        <rect
          x="0"
          y="0"
          width="310"
          height="40"
          rx="20"
          fill="#2563eb"
          stroke="#ffffff"
          strokeWidth="4"
        />
        <text
          x="155"
          y="26"
          textAnchor="middle"
          fontFamily="'Nunito', sans-serif"
          fontWeight="800"
          fontSize="19"
          fill="#fef9c3"
          letterSpacing="1.5"
        >
          Build • Manage • Grow
        </text>
      </g>
    </svg>
  );
}

export function CeoAvatarSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#dbeafe" stroke="#ffffff" strokeWidth="4" />
      <path d="M14 57 C16 44, 48 44, 50 57" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="2.5" />
      <polygon points="28,45 36,45 32,56" fill="#ffffff" />
      <polygon points="30.5,45 33.5,45 33,55 32,57 31,55" fill="#facc15" />
      <rect x="19" y="16" width="26" height="25" rx="9" fill="#f6c7a3" stroke="#7c2d12" strokeWidth="2" />
      <path d="M18 24 C18 11, 46 11, 46 24 C42 18, 22 18, 18 24 Z" fill="#452c1e" />
      <rect x="25" y="25" width="4" height="5" rx="2" fill="#1e293b" />
      <rect x="35" y="25" width="4" height="5" rx="2" fill="#1e293b" />
      <path d="M27 34 Q32 39 37 34" fill="none" stroke="#7c2d12" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function CashIconSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="3" y="8" width="26" height="16" rx="4" fill="#22c55e" stroke="#14532d" strokeWidth="2.5" />
      <rect x="6" y="11" width="20" height="10" rx="2" fill="#4ade80" />
      <circle cx="16" cy="16" r="4.2" fill="#16a34a" />
      <text x="16" y="19.5" textAnchor="middle" fontSize="9" fontWeight="800" fill="#dcfce7">$</text>
    </svg>
  );
}

export function DiamondIconSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <polygon points="8,7 24,7 29,14 16,27 3,14" fill="#a855f7" stroke="#581c87" strokeWidth="2.4" strokeLinejoin="round" />
      <polygon points="10,9 22,9 25,14 16,14" fill="#e9d5ff" />
      <polygon points="16,14 25,14 16,25" fill="#7e22ce" />
    </svg>
  );
}

export function EnergyIconSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <polygon
        points="18,3 7,18 15,18 13,29 25,14 17,14"
        fill="#facc15"
        stroke="#854d0e"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <polygon points="17,6 10,16 15,16" fill="#fef9c3" />
    </svg>
  );
}

export function TrophyIconSvg({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M9 6 H23 V14 C23 19 19 21 16 21 C13 21 9 19 9 14 Z" fill="#facc15" stroke="#854d0e" strokeWidth="2.2" />
      <path d="M9 9 H5 C5 14 7 15 9 15 M23 9 H27 C27 14 25 15 23 15" fill="none" stroke="#eab308" strokeWidth="2.5" />
      <rect x="14" y="21" width="4" height="4" fill="#eab308" stroke="#854d0e" strokeWidth="1.5" />
      <rect x="10" y="25" width="12" height="4" rx="2" fill="#f59e0b" stroke="#854d0e" strokeWidth="2" />
    </svg>
  );
}

export function GiftIconSvg({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect x="5" y="13" width="22" height="15" rx="3" fill="#f43f5e" stroke="#881337" strokeWidth="2.2" />
      <rect x="3" y="9" width="26" height="6" rx="2" fill="#fb7185" stroke="#881337" strokeWidth="2.2" />
      <rect x="13.5" y="9" width="5" height="19" fill="#facc15" stroke="#854d0e" strokeWidth="1.4" />
      <circle cx="13" cy="7" r="3" fill="#facc15" stroke="#854d0e" strokeWidth="1.5" />
      <circle cx="19" cy="7" r="3" fill="#facc15" stroke="#854d0e" strokeWidth="1.5" />
    </svg>
  );
}

export function StarIconSvg({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <polygon
        points="16,3 20,12 29,12.5 22,18.5 24,27.5 16,22.5 8,27.5 10,18.5 3,12.5 12,12"
        fill="#facc15"
        stroke="#92400e"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BubbleIcon({ icon }: { icon: EmployeeBubble['icon'] }) {
  const colors: Record<EmployeeBubble['icon'], { bg: string; label: string }> = {
    pc: { bg: '#2563eb', label: 'PC' },
    chair: { bg: '#7c3aed', label: 'CH' },
    coffee: { bg: '#b45309', label: '☕' },
    food: { bg: '#ea580c', label: '🍴' },
    restroom: { bg: '#0284c7', label: 'WC' },
    chat: { bg: '#16a34a', label: '💬' },
    money: { bg: '#15803d', label: '$' },
    chart: { bg: '#2563eb', label: '↗' },
    clock: { bg: '#4f46e5', label: '⏱' },
    idea: { bg: '#eab308', label: '★' },
    bug: { bg: '#0f172a', label: '</>' },
    alert: { bg: '#e11d48', label: '!' },
    sleep: { bg: '#6366f1', label: 'Z' },
  };
  const cfg = colors[icon] ?? colors.idea;
  return (
    <span
      className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md px-1 text-[10px] font-extrabold text-white"
      style={{ backgroundColor: cfg.bg }}
      aria-hidden="true"
    >
      {cfg.label}
    </span>
  );
}
