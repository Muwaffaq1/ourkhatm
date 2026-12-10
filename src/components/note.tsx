'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from './ui';

/**
 * A circle's note in the dark band: three lines, with "More" when it runs longer,
 * so a long note never pushes the progress off the first screen.
 */
export function BandNote({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);

  return (
    <div className={cn('mx-auto mt-2 max-w-[34ch]', className)}>
      <p ref={ref} dir="auto" className={cn('text-[15px] leading-relaxed break-words whitespace-pre-line text-white/65', !open && 'line-clamp-3')}>{text}</p>
      {(long || open) && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
          className="mt-1 rounded-full px-2 py-1 text-[14px] font-medium text-white/85 underline underline-offset-4 hover:text-white">
          {open ? 'Less' : 'More'}
        </button>
      )}
    </div>
  );
}

/** Long circle names (they can be 80 characters) step down a size instead of running five lines. */
export const titleSize = (name: string) =>
  name.length > 48 ? 'text-[26px] sm:text-[34px]' : name.length > 28 ? 'text-[29px] sm:text-[38px]' : 'text-[32px] sm:text-[40px]';
