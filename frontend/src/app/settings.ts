// The ONE reader of import.meta.env (plan T6a). Everything else asks this module, so a setting has one name and
// one default, and tests can pass their own settings in.
export interface Settings {
  /** Where the API lives; same origin on Vercel and through the Vite proxy in dev. */
  apiBase: string;
  /** Development build (logger writes to the console). */
  dev: boolean;
}

export function readSettings(env: Record<string, unknown> = import.meta.env): Settings {
  const base = typeof env.VITE_API_BASE === 'string' && env.VITE_API_BASE.trim() ? env.VITE_API_BASE.trim() : '/api';
  return { apiBase: base.replace(/\/+$/, ''), dev: env.DEV === true };
}

export const settings: Settings = readSettings();
