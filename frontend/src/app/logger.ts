// An injectable logger (plan T6a): the console in development, errors only in production (no user text is ever
// passed in — callers log codes and request ids). Tests swap it with setLogger.
export interface Logger {
  info: (message: string, detail?: Record<string, unknown>) => void;
  error: (message: string, detail?: Record<string, unknown>) => void;
}

const silent = () => {};

export function consoleLogger(dev: boolean): Logger {
  return {
    info: dev ? (m, d) => console.info(`[spotter] ${m}`, d ?? '') : silent,
    error: (m, d) => console.error(`[spotter] ${m}`, d ?? ''),
  };
}

let current: Logger = consoleLogger(false);

export function setLogger(next: Logger): void { current = next; }
export function logger(): Logger { return current; }
