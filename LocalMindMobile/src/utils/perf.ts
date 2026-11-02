/**
 * Lightweight performance instrumentation (dev-only).
 *
 * Enables an objective before/after comparison of the app's hot paths without
 * spamming production consoles. All timers are no-op unless `__DEV__` is set
 * (Metro dev builds). Timing is printed to the console, never surfaced in UI.
 */
export const perf = {
  /** Times an async operation and logs it under `label`. */
  async time<T>(label: string, fn: Promise<T>): Promise<T> {
    const start = Date.now();
    const res = await fn;
    const ms = Date.now() - start;
    logPerf(label, ms);
    return res;
  },
  /** Times a synchronous operation and logs it under `label`. */
  sync<T>(label: string, fn: () => T): T {
    const start = Date.now();
    const res = fn();
    logPerf(label, Date.now() - start);
    return res;
  },
};

function logPerf(label: string, ms: number): void {
  if (ms < 1) return;
  try {
    // Only log when explicitly enabled in dev builds. Keeps production quiet.
    // eslint-disable-next-line no-restricted-globals
    const enabled =
      (typeof __DEV__ !== 'undefined' && __DEV__) ||
      (typeof process !== 'undefined' && process.env?.LOCALMIND_PERF === '1');
    if (enabled) {
      console.log(`[PERF] ${label} — ${ms}ms`);
    }
  } catch {
    // no-op on devices without console
  }
}