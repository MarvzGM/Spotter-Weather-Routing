// Light / dark: `?mode=light|dark` (tests, the design check) wins, else the device's setting, else what the person
// picked with the header button. One tiny store so the shell (theme) and the header button agree.
import { useSyncExternalStore } from 'react';

export type ColorMode = 'light' | 'dark';
const DARK = '(prefers-color-scheme: dark)';

export function pickMode(search: string, prefersDark: boolean): ColorMode {
  const asked = new URLSearchParams(search).get('mode');
  if (asked === 'light' || asked === 'dark') return asked;
  return prefersDark ? 'dark' : 'light';
}

const media = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(DARK) : null);
let chosen: ColorMode | null = null;
const listeners = new Set<() => void>();

function current(): ColorMode {
  return chosen ?? pickMode(typeof window !== 'undefined' ? window.location.search : '', media()?.matches ?? false);
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const m = media();
  m?.addEventListener('change', fn);
  return () => { listeners.delete(fn); m?.removeEventListener('change', fn); };
}

export function setColorMode(mode: ColorMode): void {
  chosen = mode;
  listeners.forEach((fn) => fn());
}

export function useColorMode(): ColorMode {
  return useSyncExternalStore(subscribe, current, () => 'light');
}
