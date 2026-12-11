import type * as React from 'react';
import Link from 'next/link';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

type Variant = 'primary' | 'ink' | 'secondary' | 'ghost' | 'danger';

const base =
  'relative inline-flex items-center justify-center gap-2 rounded-full font-medium select-none whitespace-nowrap ' +
  'transition-[transform,background-color,box-shadow,opacity] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ' +
  'disabled:opacity-50 disabled:pointer-events-none';

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink-hover',
  ink: 'bg-ink text-on-ink hover:bg-ink-hover',
  secondary: 'bg-paper-2 text-ink hover:bg-sand',
  ghost: 'text-ink-2 hover:text-ink hover:bg-paper-2',
  danger: 'bg-card text-danger shadow-[0_0_0_1px_var(--color-line-2)] hover:shadow-[0_0_0_1px_var(--color-danger)]',
};

const sizes = { md: 'h-12 px-6 text-[15px]', lg: 'h-14 px-7 text-base', sm: 'h-10 px-4 text-sm' };

export function buttonClass(variant: Variant = 'primary', size: keyof typeof sizes = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = 'primary', size = 'md', className, ...props
}: React.ComponentProps<'button'> & { variant?: Variant; size?: keyof typeof sizes }) {
  return <button {...props} className={buttonClass(variant, size, className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-4 animate-spin', className)}>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** The mark: a 3×2 mosaic, five terracotta tiles and one olive, the reader's own. */
export function Mark({ className }: { className?: string }) {
  const tiles = [1, 7, 13, 19, 25, 30];
  return (
    <svg viewBox="0 0 30 20" aria-hidden className={cn('h-5 w-[30px]', className)}>
      {tiles.map((n, i) => (
        <rect key={n} x={(i % 3) * 10 + 1} y={Math.floor(i / 3) * 10 + 1} width="8" height="8" rx="2.4"
          fill="currentColor" opacity={i === 5 ? 0.35 : 1} />
      ))}
    </svg>
  );
}

export function Wordmark({ href = '/', className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn('inline-flex items-center gap-2 text-ink', className)} aria-label="ourkhatm home">
      <Mark />
      <span className="font-display text-[19px] font-semibold tracking-[-0.01em]">ourkhatm</span>
    </Link>
  );
}

/** A field with its label inside the box, so the label never drifts from its input. */
export function Field({
  label, hint, error, id, children,
}: { label: string; hint?: string; error?: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className={cn(
        'rounded-2xl bg-card shadow-[0_0_0_1px_var(--color-line-2)] transition-shadow duration-150 focus-within:shadow-[0_0_0_2px_var(--color-ink)]',
        error && 'shadow-[0_0_0_2px_var(--color-danger)] focus-within:shadow-[0_0_0_2px_var(--color-danger)]',
      )}>
        <label htmlFor={id} className="block px-4 pt-2.5 text-[12px] font-medium text-ink-3">{label}</label>
        {children}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="px-1 text-sm text-danger">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="px-1 text-[13px] text-ink-3">{hint}</p>
      ) : null}
    </div>
  );
}

/** For inputs inside <Field>: the box belongs to the field. */
export const inputClass =
  'block w-full bg-transparent px-4 pt-0.5 pb-3 text-[16px] text-ink placeholder:text-ink-3 outline-none';

/** For a bare input with no Field around it. */
export const boxInputClass =
  'w-full rounded-2xl bg-card px-4 py-3 text-[16px] text-ink placeholder:text-ink-3 shadow-[0_0_0_1px_var(--color-line-2)] ' +
  'outline-none transition-shadow duration-150 focus:shadow-[0_0_0_2px_var(--color-ink)]';

export function Avatar({ name, colors, size = 32, ring = true, className }: {
  name: string; colors: { solid: string; on: string }; size?: number; ring?: boolean; className?: string;
}) {
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  return (
    <span
      aria-hidden
      className={cn('relative inline-grid shrink-0 place-items-center rounded-full', ring && 'ring-2 ring-paper', className)}
      style={{
        width: size, height: size, color: colors.on,
        // Lit from the top left, with a fine ring in the person's own colour: depth without a pattern.
        background: `radial-gradient(circle at 30% 22%, rgb(255 255 255 / 0.6), transparent 62%), ${colors.solid}`,
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${colors.on} 14%, transparent), inset 0 -${Math.max(2, Math.round(size / 10))}px ${Math.round(size / 4)}px color-mix(in srgb, ${colors.on} 10%, transparent)`,
      }}
    >
      <span className="font-display font-semibold" style={{ fontSize: Math.round(size * 0.44), letterSpacing: '-0.02em' }}>{letter}</span>
    </span>
  );
}

/** The eight-point star (two squares, as in the rub el hizb), holding a juz number. */
/** Gold, used only for finishing: a completed juz in the feed and a completed khatm. */
export const GOLD = { hi: '#f8e9b0', mid: '#dcb04a', lo: '#a9791d', ink: '#3b2905', text: '#94680d' };

function GoldDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={GOLD.hi} /><stop offset="0.5" stopColor={GOLD.mid} /><stop offset="1" stopColor={GOLD.lo} />
      </linearGradient>
    </defs>
  );
}

export function StarNumber({ n, size = 40, fill = 'var(--color-paper-2)', color = 'var(--color-ink)', gold, className }: { n: number | string; size?: number; fill?: string; color?: string; gold?: boolean; className?: string }) {
  if (gold) { fill = 'url(#gold-star)'; color = GOLD.ink; }
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 size-full">
        {gold && <GoldDefs id="gold-star" />}
        <polygon points="20.00,2.50 25.13,7.63 32.37,7.63 32.37,14.87 37.50,20.00 32.37,25.13 32.37,32.37 25.13,32.37 20.00,37.50 14.87,32.37 7.63,32.37 7.63,25.13 2.50,20.00 7.63,14.87 7.63,7.63 14.87,7.63" fill={fill} stroke={fill} strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <span className="relative font-semibold tabular" style={{ color, fontSize: Math.round(size * 0.36), letterSpacing: '-0.02em' }}>{n}</span>
    </span>
  );
}

/** A metal-rimmed eight-point star medal, for the khatm goal (Peloton-style badge). */
export function Medal({ label, caption, size = 72, gold, className }: { label: React.ReactNode; caption?: string; size?: number; gold?: boolean; className?: string }) {
  // Same gradient everywhere, so a shared id is safe (and works in server components).
  const id = gold ? 'medal-gold' : 'medal';
  return (
    <span className={cn('relative inline-grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" aria-hidden className="absolute inset-0 size-full drop-shadow-[0_6px_10px_rgb(0_0_0/0.25)]">
        <defs>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
            {gold
              ? <><stop offset="0" stopColor={GOLD.hi} /><stop offset="0.45" stopColor={GOLD.lo} /><stop offset="0.7" stopColor={GOLD.mid} /><stop offset="1" stopColor="#7a5512" /></>
              : <><stop offset="0" stopColor="#f4f3ef" /><stop offset="0.45" stopColor="#a9a7a1" /><stop offset="0.7" stopColor="#e9e8e3" /><stop offset="1" stopColor="#7d7b75" /></>}
          </linearGradient>
        </defs>
        <polygon points="20.00,1.00 25.56,6.56 33.44,6.56 33.44,14.44 39.00,20.00 33.44,25.56 33.44,33.44 25.56,33.44 20.00,39.00 14.44,33.44 6.56,33.44 6.56,25.56 1.00,20.00 6.56,14.44 6.56,6.56 14.44,6.56" fill={`url(#${id}-rim)`} stroke={`url(#${id}-rim)`} strokeWidth="2" strokeLinejoin="round" />
        <polygon points="20.00,3.80 24.74,8.54 31.46,8.54 31.46,15.26 36.20,20.00 31.46,24.74 31.46,31.46 24.74,31.46 20.00,36.20 15.26,31.46 8.54,31.46 8.54,24.74 3.80,20.00 8.54,15.26 8.54,8.54 15.26,8.54" fill="#141414" stroke="#141414" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="relative flex flex-col items-center leading-none text-white">
        <span className="font-display font-semibold tabular" style={{ fontSize: Math.round(size * 0.3), letterSpacing: '-0.03em' }}>{label}</span>
        {caption && <span className="mt-0.5 font-semibold tracking-[0.14em] uppercase opacity-70" style={{ fontSize: Math.max(7, Math.round(size * 0.1)) }}>{caption}</span>}
      </span>
    </span>
  );
}

/** The dark band every screen opens with: wordmark, a small overline, a title. Content after it can pull up over its edge. */
// The wordmark lines up with the home page's: the band pads 20px, so 1040 + 12px each side lands on home's 1080 row with 32px sides.
export function BandHeader({ overline, title, children, href = '/', art, className }: {
  overline?: React.ReactNode; title: React.ReactNode; children?: React.ReactNode; href?: string; art?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn('hero-band bleed relative isolate overflow-hidden px-5 text-center text-white', className)}>
      {art}
      <header className="safe-t mx-auto flex h-16 max-w-[1040px] items-center sm:px-3"><Wordmark href={href} className="text-white" /></header>
      <div className="mx-auto max-w-[520px] pt-6 pb-24">
        {overline && <Chip>{overline}</Chip>}
        <h1 className="mx-auto mt-4 max-w-[18ch] font-display text-[34px] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">{title}</h1>
        {children && <div className="mx-auto mt-2 max-w-[34ch] text-[15px] leading-relaxed text-white/65">{children}</div>}
      </div>
    </div>
  );
}

/** A small eight-point star, used as the default mark inside a Chip. */
export function StarGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden className={cn('size-3', className)} fill="currentColor">
      <path d="M6 0.5 7.3 2.9 10 2l-.9 2.7L11.5 6 9.1 7.3 10 10l-2.7-.9L6 11.5 4.7 9.1 2 10l.9-2.7L.5 6l2.4-1.3L2 2l2.7.9Z" />
    </svg>
  );
}

/**
 * Replaces the tiny uppercase "eyebrow" over headings: a quiet pill in sentence case,
 * led by a person's avatar or a mark, so it reads as context rather than decoration.
 */
export function Chip({ lead, children, tone = 'dark', className }: {
  lead?: React.ReactNode; children: React.ReactNode; tone?: 'dark' | 'light'; className?: string;
}) {
  return (
    <span className={cn(
      'inline-flex h-8 items-center gap-2 rounded-full pr-3.5 text-[13px] font-medium',
      lead === null ? 'pl-3.5' : 'pl-1.5',
      tone === 'dark' ? 'bg-white/[0.08] text-white/85 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] backdrop-blur-sm' : 'bg-card text-ink-2 shadow-[0_0_0_1px_var(--color-line-2)]',
      className,
    )}>
      {lead === undefined
        ? <span className={cn('grid size-5 place-items-center rounded-full', tone === 'dark' ? 'bg-white/12' : 'bg-paper-2')}><StarGlyph className="size-2.5" /></span>
        : lead}
      {children}
    </span>
  );
}

/** A small gold star badge, pinned to an avatar when that person finished a juz. */
export function GoldBadge({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('grid size-4 place-items-center rounded-full bg-card', className)}>
      <svg viewBox="0 0 12 12" className="size-3.5">
        <GoldDefs id="gold-badge" />
        <path d="M6 .5 7.3 2.9 10 2l-.9 2.7L11.5 6 9.1 7.3 10 10l-2.7-.9L6 11.5 4.7 9.1 2 10l.9-2.7L.5 6l2.4-1.3L2 2l2.7.9Z" fill="url(#gold-badge)" />
      </svg>
    </span>
  );
}

/** Juz handed out to the people who joined: one point branching to three. */
export function ShareOutIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={cn('size-[18px]', className)} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M5.5 10h3.5M9 10c1.6 0 2.4-5 5-5M9 10c1.6 0 2.4 5 5 5M9 10h5" />
      <circle cx="4" cy="10" r="2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="5" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="10" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="15" r="1.9" fill="currentColor" stroke="none" />
    </svg>
  );
}
