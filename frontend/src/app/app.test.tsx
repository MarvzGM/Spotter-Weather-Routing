// AC26 (unit half): CrashGuard and the offline notice render their states; the settings reader and the theme's
// mode pick behave.
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfflineNotice } from './App';
import { CrashGuard } from './CrashGuard';
import { setLogger, type Logger } from './logger';
import { readSettings } from './settings';
import { buildTheme, pickMode } from './theme';

function Boom(): never { throw new Error('render failed'); }

afterEach(() => { vi.restoreAllMocks(); });

describe('CrashGuard', () => {
  it('shows plain words and a reload instead of a blank page, and logs the message only', () => {
    const log: Logger = { info: vi.fn(), error: vi.fn() };
    setLogger(log);
    vi.spyOn(console, 'error').mockImplementation(() => {}); // React's own report of the caught error
    render(<CrashGuard><Boom /></CrashGuard>);
    expect(screen.getByRole('alert').textContent).toContain('Something broke on this page');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(log.error).toHaveBeenCalledWith('page crashed', expect.objectContaining({ message: 'render failed' }));
  });

  it('shows its children when nothing breaks', () => {
    render(<CrashGuard><p>fine</p></CrashGuard>);
    expect(screen.getByText('fine')).toBeTruthy();
  });
});

describe('OfflineNotice', () => {
  it('appears when the browser goes offline and leaves when it is back', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    render(<OfflineNotice />);
    expect(screen.queryByRole('status')).toBeNull();
    online.mockReturnValue(false);
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('status').textContent).toContain('You are offline');
    online.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('settings', () => {
  it('defaults the API to /api and trims a trailing slash', () => {
    expect(readSettings({}).apiBase).toBe('/api');
    expect(readSettings({ VITE_API_BASE: 'https://x.test/api/', DEV: true })).toEqual({ apiBase: 'https://x.test/api', dev: true });
  });
});

describe('theme', () => {
  it('?mode wins over the device setting', () => {
    expect(pickMode('?mode=dark', false)).toBe('dark');
    expect(pickMode('?mode=light', true)).toBe('light');
    expect(pickMode('', true)).toBe('dark');
    expect(pickMode('?mode=nonsense', false)).toBe('light');
  });

  it('reads its colours from the tokens, and keeps MUI defaults when a token is missing', () => {
    // What getComputedStyle would hand back for the dark tokens (computed values, not source text).
    const brand = 'rgb(96, 165, 250)';
    const base = 'rgb(14, 18, 21)';
    const tokens: Record<string, string> = { '--color-brand': brand, '--surface-base': base, '--surface-raised': 'rgb(28, 34, 38)' };
    const theme = buildTheme('dark', (n) => tokens[n] ?? '');
    expect(theme.palette.mode).toBe('dark');
    expect(theme.palette.primary.main).toBe(brand);
    expect(theme.palette.background.default).toBe(base);
    expect(buildTheme('light', () => '').palette.primary.main).toBeTruthy();
  });
});
