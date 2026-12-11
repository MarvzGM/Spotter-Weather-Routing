// Small read-only parts (plan T6a, ported from the Parking App onto ui.css): AlertLine, MixBar, FactChips, RowLine,
// Stats. Each takes its data as props and never fetches. Colour only adds to the words: every part says its meaning.
import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from './icons';

// ── AlertLine ──
export interface AlertLineProps {
  tone: 'bad' | 'mid' | 'info';
  words: string;
  /** Without the icon, when the row already carries its own sign. */
  bare?: boolean;
  /** An action at the line's end (a Retry button). */
  end?: ReactNode;
}
export function AlertLine({ tone, words, bare = false, end }: AlertLineProps) {
  return (
    <p className="ui-alert" data-part="alert-line" data-tone={tone} role={tone === 'bad' ? 'alert' : 'status'}>
      {bare ? null : <Icon name={tone === 'info' ? 'info' : 'warn'} />}
      <span>{words}</span>
      {end ? <span className="ui-alert-end">{end}</span> : null}
    </p>
  );
}

// ── MixBar ──
export interface MixPart {
  value: number;
  /** A CSS colour expression, normally a token: `var(--some-role)`. */
  color: string;
}
export interface MixBarProps {
  /** The bar's words, read out (every part and its amount). */
  label: string;
  parts: MixPart[];
  big?: boolean;
}
/** Each part's share of the whole, in percent; an empty whole gives no part (and no division by zero). */
export function mixWidths(values: number[]): number[] {
  const total = values.reduce((a, b) => a + Math.max(0, b), 0);
  return values.map((v) => (total ? (Math.max(0, v) * 100) / total : 0));
}
export function MixBar({ label, parts, big = false }: MixBarProps) {
  const widths = mixWidths(parts.map((p) => p.value));
  return (
    <span className="ui-mix" data-part="mix-bar" data-big={big ? 'true' : undefined} role="img" aria-label={label}>
      {parts.map((p, i) => (widths[i]
        ? <span key={i} className="ui-mix-part" style={{ width: `${widths[i]}%`, '--part': p.color } as CSSProperties} />
        : null))}
    </span>
  );
}

// ── FactChips ──
export interface Fact {
  text: string;
  icon?: IconName;
  tone?: 'good' | 'mid' | 'bad';
}
export function FactChips({ facts }: { facts: Fact[] }) {
  const shown = facts.filter((f) => /\S/.test(f.text));
  if (!shown.length) return null;
  return (
    <ul className="ui-facts" data-part="fact-chips">
      {shown.map((f) => (
        <li key={`${f.icon ?? f.tone ?? ''}${f.text}`} className="ui-fact" data-tone={f.tone}>
          {f.icon ? <Icon name={f.icon} /> : null}
          {f.text}
        </li>
      ))}
    </ul>
  );
}

// ── RowLine ──
export interface RowLineProps {
  title: string;
  lines?: Array<string | null | undefined | false>;
  lead?: ReactNode;
  end?: ReactNode;
  /** Extra content under the lines (chips, an alert). */
  under?: ReactNode;
  strong?: boolean;
}
export function RowLine({ title, lines = [], lead, end, under, strong = false }: RowLineProps) {
  const shown = lines.filter((l): l is string => !!l);
  return (
    <div className="ui-row" data-part="row-line">
      {lead ? <span className="ui-row-lead">{lead}</span> : null}
      <div className="ui-row-body">
        <p className="ui-row-title" data-strong={strong ? 'true' : undefined}>{title}</p>
        {shown.map((l, i) => <p key={i} className="ui-row-line">{l}</p>)}
        {under}
      </div>
      {end ? <span className="ui-row-end">{end}</span> : null}
    </div>
  );
}

// ── Stats ──
export interface Stat {
  value: string;
  name: string;
  tone?: 'hl' | 'bad';
}
export function Stats({ stats }: { stats: Stat[] }) {
  return (
    <div className="ui-stats" data-part="stats" style={{ '--count': Math.max(1, stats.length) } as CSSProperties}>
      {stats.map((s) => (
        <div key={s.name} className="ui-stat">
          <b className="ui-stat-value" data-tone={s.tone}>{s.value}</b>
          <span className="ui-stat-name">{s.name}</span>
        </div>
      ))}
    </div>
  );
}
