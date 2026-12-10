import { cn } from './ui';

/**
 * A tiered minaret in the Madinah style: square base, shafts narrowing upward,
 * three balconies on corbels, a pointed cap and a crescent finial.
 * Drawn solid; the caller sets its colour and opacity.
 */
export function Minaret({ className }: { className?: string }) {
  const dark = '#121212';
  return (
    <svg viewBox="0 0 60 400" aria-hidden className={cn('pointer-events-none', className)} fill="currentColor">
      {/* Crescent and spire */}
      <path d="M30 2a6 6 0 1 0 5.2 9A4.6 4.6 0 1 1 30 2Z" />
      <rect x="29.2" y="12" width="1.6" height="26" rx="0.8" />
      <circle cx="30" cy="22" r="1.8" />
      <circle cx="30" cy="30" r="1.4" />
      {/* Cap */}
      <path d="M30 38c5 6 11 14 11 26 0 6-3 10-11 10s-11-4-11-10c0-12 6-20 11-26Z" />
      <rect x="23" y="74" width="14" height="6" />
      {/* Top balcony */}
      <rect x="17" y="80" width="26" height="3" rx="1" />
      <rect x="18" y="83" width="24" height="5" />
      <path d="M18 88h24l-4 6H22Z" />
      {/* Upper shaft */}
      <rect x="22" y="94" width="16" height="58" />
      <rect x="28" y="104" width="4" height="12" rx="2" fill={dark} />
      <rect x="28" y="128" width="4" height="12" rx="2" fill={dark} />
      {/* Middle balcony */}
      <rect x="14" y="152" width="32" height="3" rx="1" />
      <rect x="15" y="155" width="30" height="6" />
      <path d="M15 161h30l-5 8H20Z" />
      {/* Middle shaft */}
      <rect x="20" y="169" width="20" height="78" />
      <rect x="27.5" y="182" width="5" height="16" rx="2.5" fill={dark} />
      <rect x="27.5" y="214" width="5" height="16" rx="2.5" fill={dark} />
      {/* Lower balcony */}
      <rect x="12" y="247" width="36" height="3" rx="1" />
      <rect x="13" y="250" width="34" height="6" />
      <path d="M13 256h34l-5 9H18Z" />
      {/* Lower shaft */}
      <rect x="18" y="265" width="24" height="75" />
      <rect x="27" y="280" width="6" height="20" rx="3" fill={dark} />
      <rect x="27" y="312" width="6" height="18" rx="3" fill={dark} />
      {/* Base */}
      <rect x="14" y="340" width="32" height="6" />
      <rect x="12" y="346" width="36" height="54" />
      <path d="M24 400v-26a6 6 0 0 1 12 0v26Z" fill={dark} />
    </svg>
  );
}
