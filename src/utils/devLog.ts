type LogArgs = Parameters<typeof console.log>;

export const devLog = {
  log: (...args: LogArgs): void => {
    if (import.meta.env.DEV) console.log(...args);
  },
  warn: (...args: LogArgs): void => {
    if (import.meta.env.DEV) console.warn(...args);
  },
  error: (...args: LogArgs): void => {
    if (import.meta.env.DEV) console.error(...args);
  },
};
