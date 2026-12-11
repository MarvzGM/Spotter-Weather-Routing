// The MUI theme, built from tokens.css (plan T6a, MA5): every colour, radius and font is READ from the CSS custom
// properties on <html>, so tokens.css stays the one source and dark mode is just data-theme="dark" on <html>.
// MUI needs real colour values for its own maths (hover shades, contrast text), hence getComputedStyle rather than
// var() strings. A token that is not there (jsdom) leaves MUI's default for that slot.
import { createTheme, type Theme, type ThemeOptions } from '@mui/material/styles';

export type ColorMode = 'light' | 'dark';

type Read = (name: string) => string;

export function cssReader(el: Element = document.documentElement): Read {
  const style = getComputedStyle(el);
  return (name) => style.getPropertyValue(name).trim();
}

function color(read: Read, name: string): { main: string } | undefined {
  const v = read(name);
  return v ? { main: v } : undefined;
}

export function buildTheme(mode: ColorMode, read: Read = cssReader()): Theme {
  const palette: NonNullable<ThemeOptions['palette']> = { mode };
  const primary = color(read, '--color-brand');
  if (primary) palette.primary = primary;
  const error = color(read, '--color-danger');
  if (error) palette.error = error;
  const warning = color(read, '--color-warning');
  if (warning) palette.warning = warning;
  const success = color(read, '--color-success');
  if (success) palette.success = success;
  const info = color(read, '--color-info');
  if (info) palette.info = info;
  const base = read('--surface-base');
  const raised = read('--surface-raised');
  if (base && raised) palette.background = { default: base, paper: raised };
  const text = read('--color-text');
  const muted = read('--color-text-muted');
  if (text && muted) palette.text = { primary: text, secondary: muted };
  const line = read('--color-line');
  if (line) palette.divider = line;

  const font = read('--font-body');
  const radius = parseFloat(read('--radius-md')) || undefined;
  return createTheme({
    palette,
    ...(font ? { typography: { fontFamily: font, button: { textTransform: 'none' } } } : {}),
    ...(radius ? { shape: { borderRadius: radius } } : {}),
    components: {
      MuiButtonBase: { defaultProps: { disableRipple: true } },
    },
  });
}

/** The colour mode to show: `?mode=light|dark` (tests and the design check) wins, else the device's setting. */
export function pickMode(search: string, prefersDark: boolean): ColorMode {
  const asked = new URLSearchParams(search).get('mode');
  if (asked === 'light' || asked === 'dark') return asked;
  return prefersDark ? 'dark' : 'light';
}
