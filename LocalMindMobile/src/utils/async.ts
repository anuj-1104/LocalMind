/** Small async utilities. */
import {useEffect, useRef} from 'react';

/** Throttles a function call; leading invocation immediately. */
export function throttle<T extends (...args: never[]) => void>(fn: T, limitMs: number): T {
  let lastCall = 0;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return ((...args: Parameters<T>) => {
    const now = Date.now();
    const remaining = limitMs - (now - lastCall);
    if (remaining <= 0) {
      lastCall = now;
      fn(...args);
    } else if (!timeout) {
      timeout = setTimeout(() => {
        lastCall = Date.now();
        fn(...args);
        timeout = null;
      }, remaining);
    }
  }) as T;
}

/** Debounces a callback by `delayMs`. Returns a stable cancel function. */
export function useDebouncedCallback<A extends unknown[]>(
  callback: (...args: A) => void,
  delayMs: number,
): [(...args: A) => void, () => void] {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const debounced = (...args: A) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => callback(...args), delayMs);
  };

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
  };

  useEffect(() => cancel, []);
  return [debounced, cancel];
}

/** Track a previous value. */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>();
  useEffect(() => {
    ref.current = value;
  });
  return ref.current;
}
