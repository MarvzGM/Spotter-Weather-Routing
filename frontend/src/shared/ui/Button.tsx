// Button (plan T6a; the Parking App's press shade + the owner's small 0.97 "bounce", both from the motion tokens and
// both off under prefers-reduced-motion). Built on MUI's ButtonBase with its ripple off, so focus handling and
// keyboard activation are MUI's while the look is ours (ui.css). `busy` shows a ring, sets aria-busy and ignores taps;
// useLockedAction gives that busy state to any async action so a second tap while it runs does nothing.
import ButtonBase from '@mui/material/ButtonBase';
import CircularProgress from '@mui/material/CircularProgress';
import { useCallback, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export type ButtonKind = 'main' | 'plain' | 'quiet';

export interface ButtonProps {
  children: ReactNode;
  kind?: ButtonKind;
  size?: 'normal' | 'small';
  /** Full width of its container. */
  wide?: boolean;
  /** At most one icon, before the words. */
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  /** Read-out name when the visible words are not enough (an icon-only button). */
  label?: string;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  id?: string;
  /** For tests and the design check. */
  part?: string;
}

export function Button({
  children, kind = 'plain', size = 'normal', wide = false, icon, busy = false, disabled = false,
  type = 'button', label, onClick, id, part,
}: ButtonProps) {
  return (
    <ButtonBase
      className="ui-btn"
      disableRipple
      type={type}
      id={id}
      data-part={part ?? 'button'}
      data-kind={kind}
      data-size={size}
      data-wide={wide ? 'true' : undefined}
      aria-busy={busy || undefined}
      aria-label={label}
      disabled={disabled || busy}
      onClick={(event) => { if (!busy) onClick?.(event as MouseEvent<HTMLButtonElement>); }}
    >
      {busy
        ? <span className="ui-btn-ring" data-part="busy-ring"><CircularProgress color="inherit" size="1.1em" thickness={5} aria-hidden /></span>
        : icon ? <Icon name={icon} /> : null}
      {children}
    </ButtonBase>
  );
}

/**
 * Wraps an async action so it runs once at a time: while it runs, `busy` is true and further calls are ignored
 * (they resolve to undefined without starting the action again).
 */
export function useLockedAction<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (...args: A): Promise<R | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      return await action(...args);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [action]);
  return { run, busy };
}
