import { normalizeApiError, type NormalizedApiError } from "@/lib/api-error";
import { useCallback, useEffect, useRef, useState } from "react";

export function useAsyncAction() {
  const locks = useRef(new Set<string>());
  const mounted = useRef(true);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [actionError, setActionError] = useState<NormalizedApiError | null>(
    null,
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const clearActionError = useCallback(() => setActionError(null), []);
  const reportActionError = useCallback((error: unknown, fallback?: string) => {
    const normalized = normalizeApiError(error, fallback);
    if (mounted.current && normalized.kind !== "cancelled")
      setActionError(normalized);
    return normalized.message;
  }, []);
  const runAction = useCallback(
    async <T>(
      key: string,
      operation: () => Promise<T>,
    ): Promise<T | undefined> => {
      if (locks.current.has(key)) return;
      locks.current.add(key);
      if (mounted.current) {
        setActionError(null);
        setPending(new Set(locks.current));
      }
      try {
        return await operation();
      } catch (error) {
        const normalized = normalizeApiError(error);
        if (mounted.current && normalized.kind !== "cancelled")
          setActionError(normalized);
        return undefined;
      } finally {
        locks.current.delete(key);
        if (mounted.current) setPending(new Set(locks.current));
      }
    },
    [],
  );
  const isActionPending = (key: string) => pending.has(key);
  return {
    actionError,
    clearActionError,
    reportActionError,
    runAction,
    isActionPending,
  };
}
