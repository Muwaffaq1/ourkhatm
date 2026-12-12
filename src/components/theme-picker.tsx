'use client';
import { cn } from '@/components/ui';
import { setThemeChoice, useThemeChoice, type ThemeChoice } from '@/lib/theme';

const OPTIONS: [ThemeChoice, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];

/** Light, dark, or follow the phone. Saved on this device. */
export function ThemePicker({ className, label = true }: { className?: string; label?: boolean }) {
  const choice = useThemeChoice();
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2', className)}>
      {label && <span id="appearance-label" className="text-[15px] font-medium text-ink">Appearance</span>}
      <div role="group" aria-label={label ? undefined : 'Appearance'} aria-labelledby={label ? 'appearance-label' : undefined}
        className="grid shrink-0 grid-cols-3 rounded-full bg-paper-2 p-1 shadow-[inset_0_0_0_1px_var(--color-line)]">
        {OPTIONS.map(([value, name]) => (
          <button key={value} type="button" aria-pressed={choice === value} onClick={() => setThemeChoice(value)}
            className={cn('h-9 rounded-full px-2.5 text-[13px] font-medium sm:px-3.5 transition-[color,background-color,box-shadow] duration-150 ease-out',
              choice === value ? 'bg-card text-ink shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
