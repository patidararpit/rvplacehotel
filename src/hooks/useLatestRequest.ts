import { useCallback, useEffect, useRef } from "react";

export function useLatestRequest() {
  const requests = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const controller of active.values()) controller.abort();
      active.clear();
    };
  }, []);
  return useCallback((key: string) => {
    requests.current.get(key)?.abort();
    const controller = new AbortController();
    requests.current.set(key, controller);
    return {
      signal: controller.signal,
      isCurrent: () =>
        !controller.signal.aborted && requests.current.get(key) === controller,
    };
  }, []);
}
