// Local date/time helpers: the form's date and time fields are in the browser's own zone; what leaves the browser
// is ISO 8601 with that zone's offset, so the server never has to guess the zone.
const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12-12" for a date input, in local time. */
export function dateValue(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "08:00" for a time input, in local time. */
export function timeValue(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The local instant a date input + time input name, or null when either is empty or not a real time. */
export function fromLocalFields(date: string, time: string): Date | null {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dm || !tm) return null;
  const [y, mo, d, h, mi] = [dm[1], dm[2], dm[3], tm[1], tm[2]].map(Number) as [number, number, number, number, number];
  const at = new Date(y, mo - 1, d, h, mi, 0, 0);
  // new Date rolls 31 Feb into March, and a clock-change gap moves the hour: refuse both.
  if (at.getFullYear() !== y || at.getMonth() !== mo - 1 || at.getDate() !== d || at.getHours() !== h || at.getMinutes() !== mi) return null;
  return at;
}

/** ISO 8601 with the local offset, minutes precision: "2026-12-12T08:00-06:00". */
export function toOffsetIso(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  return `${dateValue(d)}T${timeValue(d)}${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** An ISO time moved by whole hours, keeping its own written offset ("…T08:00-06:00" + 6 h → "…T14:00-06:00"). */
export function shiftIso(iso: string, hours: number): string {
  const at = new Date(new Date(iso).getTime() + hours * 3_600_000);
  const off = /([+-]\d{2}:\d{2}|Z)$/.exec(iso)?.[1] ?? 'Z';
  if (off === 'Z') return `${at.toISOString().slice(0, 16)}Z`;
  const minutes = (off[0] === '-' ? -1 : 1) * (Number(off.slice(1, 3)) * 60 + Number(off.slice(4, 6)));
  return `${new Date(at.getTime() + minutes * 60_000).toISOString().slice(0, 16)}${off}`;
}

/** The start of the next whole hour after `now`. */
export function nextWholeHour(now: Date): Date {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d;
}

/** Short name of the browser's zone at that instant ("CST"), or the offset ("GMT-6") when there is no name. */
export function zoneShortName(at: Date, locale?: string): string {
  const part = new Intl.DateTimeFormat(locale, { timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName');
  return part?.value ?? '';
}

/** "Fri 12 Dec 08:00" in local time. */
export function formatDayTime(d: Date, locale = 'en-GB'): string {
  const day = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replace(',', '');
  return `${day} ${timeValue(d)}`;
}
