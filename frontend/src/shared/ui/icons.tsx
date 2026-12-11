// Drawn icons (plan T6a): one 24-unit stroke set in currentColor, sized 1.25 em by ui.css. Never emoji or text
// glyphs. Domain-free names only — a business picture (a lorry, a cloud) is drawn in the entity that owns it.
import type { ReactNode } from 'react';

const PATHS = {
  pin: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  city: <><path d="M3 21V8l6-3v16" /><path d="M9 21V3l8 4v14" /><path d="M17 11h4v10" /><path d="M2 21h20" /><path d="M12 9h2M12 13h2M12 17h2" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  warn: <><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  back: <path d="M15 5l-7 7 7 7" />,
  forward: <path d="M9 5l7 7-7 7" />,
  share: <><path d="M12 3v12" /><path d="m7 8 5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>,
  play: <path d="M7 4.5v15l12-7.5L7 4.5Z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  locate: <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  swap: <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />,
  retry: <><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  offline: <><path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.5 5.2A15 15 0 0 1 22 8.8" /><path d="M5 12.6a10 10 0 0 1 4-2.2M14.8 10.6A10 10 0 0 1 19 12.6" /><path d="M8.5 16.4a5 5 0 0 1 7 0" /><path d="M12 20h.01" /><path d="m3 3 18 18" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export interface IconProps {
  name: IconName;
  /** Words read out when the icon stands alone; without them the icon is decoration and hidden from readers. */
  label?: string;
}

export function Icon({ name, label }: IconProps) {
  return (
    <svg className="ui-icon" viewBox="0 0 24 24" data-icon={name}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, focusable: false })}>
      {PATHS[name]}
    </svg>
  );
}
