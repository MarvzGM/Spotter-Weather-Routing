// Form parts (plan T6, drawn as part 5 of the approved boards): Card, Field (a visible label over its control, the
// error under it), Switch (role="switch"), and Segment — MUI's ToggleButtonGroup styled to the board's segmented
// control (exclusive; tapping the chosen one keeps it chosen).
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import { useId, type ReactNode } from 'react';

export function Card({ children, label, part }: { children: ReactNode; label?: string; part?: string }) {
  return <section className="ui-card" aria-label={label} data-part={part}>{children}</section>;
}

export interface FieldProps {
  label: string;
  error?: string | null;
  /** The control; it receives the id, the error's id and aria-invalid through the render function. */
  children: (control: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
  part?: string;
}

export function Field({ label, error, children, part }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="ui-field" data-part={part}>
      <label className="ui-label" htmlFor={id}>{label}</label>
      {children({ id, describedBy: error ? errorId : undefined, invalid: !!error })}
      {error ? <span className="ui-field-error" id={errorId} role="alert">{error}</span> : null}
    </div>
  );
}

export interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  part?: string;
}

export function Switch({ label, checked, onChange, part }: SwitchProps) {
  return (
    <button type="button" className="ui-switch" role="switch" aria-checked={checked} data-part={part}
      onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className="ui-switch-knob" aria-hidden />
    </button>
  );
}

export interface SegmentProps<T extends string | number> {
  label: string;
  value: T;
  options: Array<{ value: T; text: string }>;
  onChange: (value: T) => void;
  part?: string;
}

export function Segment<T extends string | number>({ label, value, options, onChange, part }: SegmentProps<T>) {
  const id = useId();
  return (
    <div className="ui-field" data-part={part}>
      <span className="ui-label" id={id}>{label}</span>
      <ToggleButtonGroup className="ui-seg" exclusive value={value} aria-labelledby={id}
        onChange={(_e, next: T | null) => { if (next !== null) onChange(next); }}>
        {options.map((o) => <ToggleButton key={String(o.value)} value={o.value} disableRipple>{o.text}</ToggleButton>)}
      </ToggleButtonGroup>
    </div>
  );
}
