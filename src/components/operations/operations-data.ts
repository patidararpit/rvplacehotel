import { useEffect, useRef, useState } from "react";
import { normalizeApiError } from "@/lib/api-error";
import { useLatestCallback } from "@/hooks/useLatestCallback";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { useReadCacheRefresh } from "@/hooks/useReadCacheRefresh";
import { server_post_json } from "@/services/Serviceconnection";
import { toast } from "sonner";

export type Row = Record<string, unknown>;
export const str = (value: unknown): string =>
  value == null ? "" : typeof value === "object" ? "" : String(value);
export const rows = (value: unknown): Row[] =>
  Array.isArray(value)
    ? value.filter((row): row is Row => !!row && typeof row === "object")
    : [];
export const refName = (value: unknown, field = "name"): string =>
  value && typeof value === "object" ? str((value as Row)[field]) : str(value);
export const money = (value: unknown) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    Number(value || 0),
  );
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

export function useOperations(
  allowed: boolean,
  url: string,
  filters: Row,
  collection: string,
) {
  const [data, setData] = useState<Row>({});
  const [error, setError] = useState<ReturnType<
    typeof normalizeApiError
  > | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const lastScope = useRef("");
  const latest = useLatestRequest();
  const filtersKey = JSON.stringify(filters);
  const reload = useLatestCallback(async () => {
    if (!allowed) return;
    const scope = [
      localStorage.getItem("hotel-auth"),
      localStorage.getItem("hotel-id"),
      localStorage.getItem("branch-id"),
    ].join("|");
    if (scope !== lastScope.current) {
      setData({});
      lastScope.current = scope;
    }
    const request = latest("operations");
    setLoading(true);
    setError(null);
    try {
      const response = await server_post_json(url, JSON.parse(filtersKey), {
        signal: request.signal,
        cache: "reload",
      });
      if (request.isCurrent()) setData(response.data.data || {});
    } catch (cause) {
      if (request.isCurrent()) {
        setError(normalizeApiError(cause));
        setData({});
      }
    } finally {
      if (request.isCurrent()) setLoading(false);
    }
  });
  useEffect(() => {
    void reload();
  }, [allowed, url, filtersKey, reload]);
  useReadCacheRefresh(reload);
  const mutate = async (endpoint: string, body: Row): Promise<boolean> => {
    if (pending.current) return false;
    pending.current = true;
    setSaving(true);
    try {
      const response = await server_post_json(endpoint, body);
      toast.success(response.data.message || "Saved");
      await reload();
      return true;
    } catch (cause) {
      toast.error(normalizeApiError(cause).message);
      return false;
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };
  return {
    data,
    items: rows(data[collection]),
    error,
    loading,
    saving,
    reload,
    mutate,
  };
}
export function useChoices(
  allowed: boolean,
  endpoints: Record<string, string>,
  filters: Record<string, Row> = {},
) {
  const [resolvedKey, setResolvedKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Record<string, Row>>({});
  const [error, setError] = useState<ReturnType<
    typeof normalizeApiError
  > | null>(null);
  const lastScope = useRef("");
  const latest = useLatestRequest();
  const key = JSON.stringify({ endpoints, filters });
  const reload = useLatestCallback(async () => {
    if (!allowed) return;
    const scope = [
      localStorage.getItem("hotel-auth"),
      localStorage.getItem("hotel-id"),
      localStorage.getItem("branch-id"),
    ].join("|");
    if (scope !== lastScope.current) {
      setData({});
      lastScope.current = scope;
    }
    const request = latest("choices");
    setError(null);
    setLoading(true);
    try {
      const results = await Promise.all(
        Object.entries(JSON.parse(key).endpoints as Record<string, string>).map(
          async ([name, endpoint]) =>
            [
              name,
              (
                await server_post_json(
                  endpoint,
                  { limit: 100, ...JSON.parse(key).filters[name] },
                  { signal: request.signal, cache: "reload" },
                )
              ).data.data || {},
            ] as const,
        ),
      );
      if (request.isCurrent()) {
        setResolvedKey(key);
        setData(
          Object.fromEntries(
            results.map(([name, value]) => [
              name,
              Array.isArray(value) ? { items: value } : value,
            ]),
          ),
        );
      }
    } catch (cause) {
      if (request.isCurrent()) {
        setResolvedKey(key);
        setData({});
        setError(normalizeApiError(cause));
      }
    } finally {
      if (request.isCurrent()) setLoading(false);
    }
  });
  useEffect(() => {
    void reload();
  }, [allowed, key, reload]);
  useReadCacheRefresh(reload);
  return { data: resolvedKey === key ? data : {}, loading: allowed && (loading || resolvedKey !== key), error, reload };
}
