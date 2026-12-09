declare const process: { env: Record<string, string | undefined> };

/**
 * True in development builds. Bundlers replace `process.env.NODE_ENV`; where nothing does, the
 * lookup throws and we treat it as production, so the dev-only checks never cost users anything.
 */
export const isDev: boolean = (() => {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
})();
