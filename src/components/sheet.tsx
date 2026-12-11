'use client';
import * as Dialog from '@radix-ui/react-dialog';
import { useLayoutEffect, useRef } from 'react';
import { cn } from './ui';

/** Floating sheet on phones (4px from the edges, fully rounded), centred card on wider screens. */
export function Sheet({
  open, onOpenChange, title, description, children, className, accent, overline, initialFocus,
}: {
  /** Where focus starts when it opens; for a confirmation, the safe choice. */
  initialFocus?: React.RefObject<HTMLElement | null>;
  overline?: React.ReactNode;
  open: boolean; onOpenChange: (o: boolean) => void; title: React.ReactNode; description?: React.ReactNode;
  children: React.ReactNode; className?: string; accent?: React.CSSProperties;
}) {
  // These sheets open from state, not a Radix trigger, so remember what had focus and go back to it on close.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) opener.current = document.activeElement;
  }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-40 bg-[rgb(23_37_31/0.42)]" />
        <Dialog.Content
          style={accent}
          onOpenAutoFocus={initialFocus ? (e) => { e.preventDefault(); initialFocus.current?.focus(); } : undefined}
          onCloseAutoFocus={(e) => {
            const el = opener.current;
            if (el?.isConnected) { e.preventDefault(); el.focus({ preventScroll: true }); }
          }}
          className={cn(
            'sheet fixed inset-x-1 bottom-1 z-50 mx-auto max-h-[calc(100dvh-2.5rem)] max-w-[480px] overflow-y-auto overscroll-contain rounded-[28px] bg-card px-6 pt-3 safe-b shadow-[var(--shadow-pop)] outline-none',
            'sm:bottom-auto sm:top-1/2 sm:max-h-[calc(100dvh-3rem)] sm:rounded-[28px] sm:pb-6',
            className,
          )}
        >
          <div aria-hidden className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line sm:hidden" />
          {overline && <p className="mb-1.5 text-[13px] font-medium text-ink-3">{overline}</p>}
          <Dialog.Title className="font-display text-[26px] leading-tight font-semibold tracking-[-0.01em] text-ink">{title}</Dialog.Title>
          {description ? <Dialog.Description className="mt-2 text-[15px] leading-relaxed text-ink-2">{description}</Dialog.Description> : <Dialog.Description className="sr-only">Dialog</Dialog.Description>}
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const SheetClose = Dialog.Close;
