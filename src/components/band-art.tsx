import { Minaret } from './minaret';
import { cn } from './ui';

/*
 * Faint line-free silhouettes from the two Harams, one set per screen, drawn
 * behind the dark header band. All solid shapes in currentColor; the wrapper
 * sets the (very low) opacity so they never compete with the text.
 */

const DARK = '#121212';

/** The great folding parasols of the Prophet's Mosque courtyard, open. */
export function Umbrella({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 220" aria-hidden className={className} fill="currentColor">
      <rect x="58.5" y="2" width="3" height="10" rx="1.5" />
      <path d="M4 44C24 26 42 16 60 12c18 4 36 14 56 32-7 7-14 7-21 1-6 6-13 6-20 0-5 6-10 6-15 0-5 6-10 6-15 0-7 6-14 6-20 0-7 6-14 6-21-1Z" />
      {/* Ribs */}
      <path d="M60 13 25 44M60 13 45 44M60 13v31M60 13l15 31M60 13l35 31" stroke={DARK} strokeWidth="1.2" fill="none" />
      <rect x="57.5" y="44" width="5" height="164" />
      <path d="M50 220c0-8 4-12 10-12s10 4 10 12Z" />
    </svg>
  );
}

/** The Ka'bah with its kiswa band and door, and rings of tawaf around it. */
export function Kaaba({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" aria-hidden className={className} fill="currentColor">
      <g fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.7">
        <ellipse cx="120" cy="120" rx="112" ry="24" />
        <ellipse cx="120" cy="120" rx="90" ry="18" />
        <ellipse cx="120" cy="120" rx="70" ry="13" />
      </g>
      <path d="M72 30 128 40 172 28 116 20Z" opacity="0.55" />
      <path d="M72 30 128 40v84l-56-10Z" />
      <path d="M128 40 172 28v84l-44 12Z" opacity="0.75" />
      {/* Kiswa band */}
      <path d="M72 44 128 55v7L72 51Z" fill={DARK} opacity="0.55" />
      <path d="M128 55 172 43v7l-44 12Z" fill={DARK} opacity="0.55" />
      {/* Door */}
      <path d="M104 72 116 74v30l-12-2Z" fill={DARK} opacity="0.6" />
    </svg>
  );
}

/** A mosque dome on its drum, with a crescent finial. */
export function Dome({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 150" aria-hidden className={className} fill="currentColor">
      <path d="M60 2a5 5 0 1 0 4.3 7.6A3.8 3.8 0 1 1 60 2Z" />
      <rect x="59" y="10" width="2" height="16" rx="1" />
      <circle cx="60" cy="20" r="2" />
      <path d="M60 26c16 6 30 22 30 48H30c0-26 14-42 30-48Z" />
      <rect x="26" y="74" width="68" height="4" rx="1" />
      <rect x="30" y="78" width="60" height="32" />
      {[38, 52, 66, 80].map((x) => <rect key={x} x={x - 3} y="84" width="6" height="18" rx="3" fill={DARK} />)}
      <rect x="10" y="110" width="100" height="40" />
    </svg>
  );
}

/** A row of pointed arches, like a mosque arcade or doorway. */
export function Arches({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 200" aria-hidden className={className} fill="none" stroke="currentColor">
      <path d="M8 200V96C8 56 30 26 60 8c30 18 52 48 52 88v104" strokeWidth="5" />
      <path d="M24 200V100c0-32 16-56 36-70 20 14 36 38 36 70v100" strokeWidth="3" />
      <path d="M40 200v-96c0-22 9-38 20-48 11 10 20 26 20 48v96" strokeWidth="2" />
    </svg>
  );
}

/** A hanging lantern (fanous) on its chain. */
export function Lantern({ className }: { className?: string; 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 60 200" aria-hidden className={className} fill="currentColor">
      <rect x="29" y="0" width="2" height="86" />
      <circle cx="30" cy="90" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M30 94c8 4 14 10 15 18H15c1-8 7-14 15-18Z" />
      <rect x="12" y="112" width="36" height="4" rx="1" />
      <path d="M15 116h30l-3 44H18Z" />
      <path d="M22 122h6v32h-5ZM32 122h6l-1 32h-5Z" fill={DARK} />
      <rect x="14" y="160" width="32" height="4" rx="1" />
      <path d="M18 164h24l-12 20Z" />
      <rect x="29" y="184" width="2" height="10" />
    </svg>
  );
}

export type BandArtKind = 'minarets' | 'umbrellas' | 'kaaba' | 'dome' | 'arches' | 'lanterns';

/** Positions a motif inside a dark band. The band needs `relative isolate overflow-hidden`. */
export function BandArt({ kind, className }: { kind: BandArtKind; className?: string }) {
  const side = 'absolute bottom-0';
  return (
    <div aria-hidden className={cn('pointer-events-none absolute inset-0 -z-10 mx-auto max-w-[820px] text-white opacity-[0.08]', className)}>
      {kind === 'minarets' && <>
        <Minaret className={cn(side, '-left-3 h-[430px] w-[64px] sm:left-[6%] sm:h-[560px] sm:w-[84px]')} />
        <Minaret className={cn(side, '-right-3 h-[430px] w-[64px] sm:right-[6%] sm:h-[560px] sm:w-[84px]')} />
      </>}
      {kind === 'umbrellas' && <>
        <Umbrella className={cn(side, '-left-12 h-[230px] w-[126px] sm:left-[2%]')} />
        <Umbrella className={cn(side, 'left-12 h-[170px] w-[93px] opacity-70 max-sm:hidden sm:left-[14%]')} />
        <Umbrella className={cn(side, '-right-12 h-[230px] w-[126px] sm:right-[2%]')} />
        <Umbrella className={cn(side, 'right-12 h-[170px] w-[93px] opacity-70 max-sm:hidden sm:right-[14%]')} />
      </>}
      {kind === 'kaaba' && <Kaaba className="absolute -bottom-6 left-1/2 h-[270px] w-[432px] -translate-x-1/2" />}
      {kind === 'dome' && <>
        <Dome className={cn(side, '-left-8 h-[170px] w-[136px] sm:left-[4%]')} />
        <Dome className={cn(side, '-right-8 h-[130px] w-[104px] sm:right-[4%]')} />
      </>}
      {kind === 'arches' && <>
        <Arches className={cn(side, '-left-10 h-[260px] w-[156px] sm:left-[3%]')} />
        <Arches className={cn(side, '-right-10 h-[260px] w-[156px] sm:right-[3%]')} />
      </>}
      {kind === 'lanterns' && <>
        <Lantern className="absolute top-0 left-3 h-[220px] w-[66px] sm:left-[10%]" />
        <Lantern className="absolute top-0 right-3 h-[170px] w-[51px] sm:right-[10%]" />
      </>}
    </div>
  );
}
