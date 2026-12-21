import { useEffect } from "react";
import {
  READ_CACHE_EVENT,
  READ_CACHE_EXPIRED_EVENT,
  READ_CACHE_TTL,
} from "@/lib/read-cache";
import { useLatestCallback } from "@/hooks/useLatestCallback";

/** Refresh visible read pages without replacing their current content with a loader. */
export function useReadCacheRefresh(refresh: () => unknown) {
  const run = useLatestCallback(refresh);
  useEffect(() => {
    let lastRefresh = Date.now();
    let pending: ReturnType<typeof setTimeout> | undefined;
    const refreshVisible = () => {
      if (
        document.visibilityState === "hidden" ||
        !localStorage.getItem("hotel-auth")
      )
        return;
      lastRefresh = Date.now();
      void run();
    };
    const onChange = () => {
      clearTimeout(pending);
      // Existing mutation handlers also refetch; the shared read cache deduplicates both.
      pending = setTimeout(refreshVisible, 100);
    };
    const onFocus = () => {
      if (Date.now() - lastRefresh >= READ_CACHE_TTL) refreshVisible();
    };
    const timer = setInterval(onFocus, READ_CACHE_TTL);
    window.addEventListener(READ_CACHE_EVENT, onChange);
    window.addEventListener(READ_CACHE_EXPIRED_EVENT, onChange);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearTimeout(pending);
      clearInterval(timer);
      window.removeEventListener(READ_CACHE_EVENT, onChange);
      window.removeEventListener(READ_CACHE_EXPIRED_EVENT, onChange);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [run]);
}
