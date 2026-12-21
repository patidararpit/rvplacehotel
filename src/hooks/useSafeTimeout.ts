import { useCallback, useEffect, useRef } from "react";

/** Keep existing delayed UI actions, but discard them when their owner unmounts. */
export function useSafeTimeout() {
  const timers = useRef(new Set<number>());
  const keyedTimers = useRef(new Map<string, number>());
  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const timer of active) window.clearTimeout(timer);
      active.clear();
    };
  }, []);
  return useCallback((callback: () => void, delay?: number, key?: string) => {
    if (key) {
      const previous = keyedTimers.current.get(key);
      if (previous !== undefined) {
        window.clearTimeout(previous);
        timers.current.delete(previous);
      }
    }
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, delay);
    timers.current.add(timer);
    if (key) keyedTimers.current.set(key, timer);
    return timer;
  }, []);
}
