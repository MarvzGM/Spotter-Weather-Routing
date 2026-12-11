// AC26 (unit half): the reusable Button — press shade + 0.97 bounce from the motion tokens and none under reduced
// motion, a second tap ignored while busy, at least 44 px tall — plus PageFrame's states.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Button, PageFrame, useLockedAction, mixWidths, FactChips } from './index';

const UI_CSS = readFileSync(join(__dirname, 'ui.css'), 'utf8');
const TOKENS = readFileSync(join(__dirname, '../styles/tokens.css'), 'utf8');

function rule(css: string, selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, `rule ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf('}', at));
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

function Locked({ action }: { action: () => Promise<void> }) {
  const { run, busy } = useLockedAction(action);
  return <Button kind="main" busy={busy} onClick={() => { void run(); }}>Plan</Button>;
}

describe('Button press styles come from the motion tokens', () => {
  it('scales by --press-scale and shades on press, timed by --duration / --ease', () => {
    const press = rule(UI_CSS, '.ui-btn:active:not(:disabled)');
    expect(press).toContain('transform: scale(var(--press-scale))');
    expect(press).toContain('var(--press-shade)');
    expect(rule(UI_CSS, '.ui-btn')).toMatch(/transition: transform var\(--duration\) var\(--ease\)/);
  });

  it('the tokens give a 0.97 bounce, and 1 (none) plus ~0 durations under reduced motion', () => {
    expect(TOKENS).toMatch(/--km-scale-press:0\.97;/);
    expect(TOKENS).toMatch(/--press-scale:var\(--km-scale-press\);/);
    expect(TOKENS).toMatch(/--duration:var\(--km-dur-base\);\s+--ease:var\(--km-ease-out\);/);
    const reduced = TOKENS.slice(TOKENS.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/--km-dur-base:0\.01ms/);
    expect(reduced).toMatch(/--km-scale-press:1;/);
  });

  it('is at least the 44 px tap size in both directions', () => {
    const base = rule(UI_CSS, '.ui-btn');
    expect(base).toContain('min-height: var(--tap-min)');
    expect(base).toContain('min-width: var(--tap-min)');
    expect(TOKENS).toMatch(/--tap-min:2\.75rem;/); // 2.75 × 16 = 44 px
  });
});

describe('Button behaviour', () => {
  it('is a real button with its kind, and runs onClick', () => {
    const onClick = vi.fn();
    render(<Button kind="main" onClick={onClick}>Plan</Button>);
    const btn = screen.getByRole('button', { name: 'Plan' });
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.dataset.kind).toBe('main');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('ignores a second tap while its action runs, shows a busy ring, then frees up', async () => {
    const gate = deferred();
    const action = vi.fn(() => gate.promise);
    render(<Locked action={action} />);
    const btn = screen.getByRole('button', { name: 'Plan' });

    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(action).toHaveBeenCalledTimes(1);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn).toHaveProperty('disabled', true);
    expect(btn.querySelector('[data-part="busy-ring"]')).not.toBeNull();

    await act(async () => { gate.resolve(); await gate.promise; });
    expect(btn.getAttribute('aria-busy')).toBeNull();
    expect(btn).toHaveProperty('disabled', false);
    fireEvent.click(btn);
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('frees up after its action fails, too', async () => {
    const action = vi.fn(() => Promise.reject(new Error('boom')));
    let run!: () => Promise<unknown>;
    function Probe() { run = useLockedAction(action).run; return null; }
    render(<Probe />);
    await act(async () => { await run().catch(() => undefined); });
    await act(async () => { await run().catch(() => undefined); });
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('carries at most one icon', () => {
    render(<Button icon="share">Share</Button>);
    expect(screen.getByRole('button', { name: 'Share' }).querySelectorAll('svg')).toHaveLength(1);
  });
});

describe('PageFrame states', () => {
  it('loading shows a status and no page', () => {
    render(<PageFrame state="loading"><p>page</p></PageFrame>);
    expect(screen.getByRole('status').textContent).toBe('Loading…');
    expect(screen.queryByText('page')).toBeNull();
  });

  it('failed shows the words and a working Retry', () => {
    const retry = vi.fn();
    render(<PageFrame state="failed" failedWords="Could not reach the server (ref ab12cd34)" onRetry={retry} />);
    expect(screen.getByRole('alert').textContent).toContain('(ref ab12cd34)');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('not found shows a heading and a way back', () => {
    render(<PageFrame state="notfound" homeWords="Plan a trip" />);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Plan a trip' }).getAttribute('href')).toBe('/');
  });

  it('ready shows the page', () => {
    render(<PageFrame state="ready"><p>page</p></PageFrame>);
    expect(screen.getByText('page')).toBeTruthy();
  });
});

describe('small parts', () => {
  it('mixWidths shares the whole and survives an empty one', () => {
    expect(mixWidths([30, 10, 0, 60])).toEqual([30, 10, 0, 60]);
    expect(mixWidths([0, 0])).toEqual([0, 0]);
  });

  it('FactChips leaves out a fact with no words, and draws nothing for none', () => {
    const { container, rerender } = render(<FactChips facts={[{ text: 'Has tolls' }, { text: '  ' }]} />);
    expect(container.querySelectorAll('li')).toHaveLength(1);
    rerender(<FactChips facts={[]} />);
    expect(container.querySelector('ul')).toBeNull();
  });
});
