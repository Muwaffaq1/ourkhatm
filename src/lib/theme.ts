'use client';
import { useSyncExternalStore } from 'react';
import { DARK_QUERY, THEME_KEY as KEY } from './theme-script';

/** What the person picked: follow the phone, or always light, or always dark. */
export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function readChoice(): ThemeChoice {
  try {
    const c = localStorage.getItem(KEY);
    return c === 'light' || c === 'dark' ? c : 'system';
  } catch {
    return 'system';
  }
}

const resolve = (choice: ThemeChoice): Theme =>
  choice === 'system' ? (matchMedia(DARK_QUERY).matches ? 'dark' : 'light') : choice;

function apply() {
  document.documentElement.dataset.theme = resolve(readChoice());
  notify();
}

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  apply();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) {
    // Follow the phone switching between light and dark, and choices made in another tab.
    matchMedia(DARK_QUERY).addEventListener('change', apply);
    window.addEventListener('storage', apply);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      matchMedia(DARK_QUERY).removeEventListener('change', apply);
      window.removeEventListener('storage', apply);
    }
  };
}

const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

/** The theme in use now ('light' on the server, where the head script hasn't run). */
export const useTheme = () => useSyncExternalStore(subscribe, currentTheme, () => 'light' as Theme);
/** What the person chose ('system' on the server). */
export const useThemeChoice = () => useSyncExternalStore(subscribe, readChoice, () => 'system' as ThemeChoice);
