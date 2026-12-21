import { hashKey } from "@tanstack/react-query";
import type { AxiosResponse } from "axios";

export const READ_CACHE_TTL = 150_000;
export const READ_CACHE_EXPIRED_EVENT = "api-read-cache-expired";
export const READ_CACHE_EVENT = "api-read-cache-invalidated";
const CACHE_KEY = "hotel-api-read-cache:v1";
const PAGE_PREFIX = "hotel-page-cache:v1:";
const MAX_ENTRIES = 60;
const MAX_BYTES = 2_000_000;
interface Entry {
  scope: string;
  key: string;
  expiresAt: number;
  data: unknown;
  status: number;
  statusText: string;
}
let entries: Entry[] = [];
let hydrated = false;
let generation = 0;
let scopeInput = "";
let scopePromise: Promise<string>;
const pageScope = () =>
  JSON.stringify(
    [
      "hotel-user",
      "hotel-id",
      "branch-id",
      "hotel-role",
      "user-permissions",
    ].map((key) => localStorage.getItem(key)),
  );
export async function getReadCacheScope(): Promise<string> {
  const input = JSON.stringify([
    localStorage.getItem("hotel-auth"),
    pageScope(),
  ]);
  if (scopeInput !== input || !scopePromise) {
    scopeInput = input;
    scopePromise = globalThis.crypto?.subtle
      ? crypto.subtle
          .digest("SHA-256", new TextEncoder().encode(input))
          .then((buffer) =>
            Array.from(new Uint8Array(buffer), (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join(""),
          )
      : import("crypto-js/sha256.js").then(({ default: sha256 }) =>
          sha256(input).toString(),
        );
  }
  return scopePromise;
}
function persist() {
  try {
    while (JSON.stringify(entries).length > MAX_BYTES && entries.length)
      entries.shift();
    if (entries.length)
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(entries));
    else sessionStorage.removeItem(CACHE_KEY);
  } catch {
    /* Storage may be disabled or full; memory caching still works. */
  }
}
function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const value: unknown = JSON.parse(
      sessionStorage.getItem(CACHE_KEY) || "[]",
    );
    if (Array.isArray(value))
      entries = value
        .filter(
          (entry): entry is Entry =>
            entry &&
            typeof entry.scope === "string" &&
            typeof entry.key === "string" &&
            typeof entry.expiresAt === "number" &&
            entry.expiresAt > Date.now() &&
            entry.status === 200 &&
            entry.data?.success === true &&
            !entry.data?.token &&
            !entry.data?.data?.token,
        )
        .slice(-MAX_ENTRIES);
  } catch {
    entries = [];
  }
  persist();
}
export const readCacheGeneration = () => generation;
export function getCachedRead(
  scope: string,
  key: string,
): AxiosResponse | undefined {
  hydrate();
  const entry = entries.find(
    (item) =>
      item.scope === scope && item.key === key && item.expiresAt > Date.now(),
  );
  if (!entry) return;
  // Return a copy: a consumer must never mutate another page's cached DTO.
  return {
    data: structuredClone(entry.data),
    status: entry.status,
    statusText: entry.statusText,
    headers: {},
    config: { headers: {} },
  } as AxiosResponse;
}
export function storeCachedRead(
  scope: string,
  key: string,
  response: AxiosResponse,
) {
  hydrate();
  if (
    response.status !== 200 ||
    response.data?.success !== true ||
    response.data?.token ||
    response.data?.data?.token
  )
    return;
  entries = entries.filter(
    (entry) =>
      entry.expiresAt > Date.now() &&
      entry.scope === scope &&
      entry.key !== key,
  );
  entries.push({
    scope,
    key,
    expiresAt: Date.now() + READ_CACHE_TTL,
    data: structuredClone(response.data),
    status: response.status,
    statusText: response.statusText || "OK",
  });
  entries = entries.slice(-MAX_ENTRIES);
  persist();
}
export const readCacheKey = (url: string, data: Record<string, unknown>) =>
  hashKey([url, data]);
export function getPageCache(key: string): string | null {
  try {
    const stored = sessionStorage.getItem(PAGE_PREFIX + key);
    if (!stored) return null;
    const entry = JSON.parse(stored);
    if (
      entry.scope !== pageScope() ||
      !(entry.expiresAt > Date.now()) ||
      typeof entry.value !== "string"
    ) {
      sessionStorage.removeItem(PAGE_PREFIX + key);
      return null;
    }
    return entry.value;
  } catch {
    removePageCache(key);
    return null;
  }
}
export function setPageCache(key: string, value: string) {
  try {
    const existing = Object.keys(sessionStorage).filter(
      (item) => item.startsWith(PAGE_PREFIX) && item !== PAGE_PREFIX + key,
    );
    let bytes = existing.reduce(
      (total, item) => total + (sessionStorage.getItem(item)?.length || 0),
      0,
    );
    while (existing.length >= MAX_ENTRIES || bytes + value.length > MAX_BYTES) {
      const oldest = existing.shift();
      if (!oldest) return;
      bytes -= sessionStorage.getItem(oldest)?.length || 0;
      sessionStorage.removeItem(oldest);
    }
    sessionStorage.setItem(
      PAGE_PREFIX + key,
      JSON.stringify({
        scope: pageScope(),
        expiresAt: Date.now() + READ_CACHE_TTL,
        value,
      }),
    );
  } catch {
    /* optional cache */
  }
}
export function removePageCache(key: string) {
  try {
    sessionStorage.removeItem(PAGE_PREFIX + key);
  } catch {
    /* optional cache */
  }
}
export function clearReadCache(notify = false) {
  generation += 1;
  entries = [];
  hydrated = true;
  try {
    sessionStorage.removeItem(CACHE_KEY);
    for (const key of Object.keys(sessionStorage)) {
      if (
        key.startsWith(PAGE_PREFIX) ||
        /^(hotel-dashboard:|rooms-cache-|bookings-page-cache-|kitchen-.*cache-|report_v2_|online-booking-link-)/.test(
          key,
        )
      )
        sessionStorage.removeItem(key);
    }
  } catch {
    /* optional cache */
  }
  if (notify) window.dispatchEvent(new Event(READ_CACHE_EVENT));
}
export function sweepReadCache() {
  hydrate();
  const valid = entries.filter((entry) => entry.expiresAt > Date.now());
  const expired = valid.length !== entries.length;
  if (valid.length !== entries.length) {
    entries = valid;
    persist();
  }
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(PAGE_PREFIX))
        getPageCache(key.slice(PAGE_PREFIX.length));
      // Remove legacy caches which had no expiry or session isolation.
      else if (
        /^(hotel-dashboard:|rooms-cache-|bookings-page-cache-|kitchen-.*cache-|report_v2_|online-booking-link-)/.test(
          key,
        )
      )
        sessionStorage.removeItem(key);
    }
  } catch {
    /* optional cache */
  }
  if (expired && typeof window !== "undefined")
    window.dispatchEvent(new Event(READ_CACHE_EXPIRED_EVENT));
}
if (typeof window !== "undefined" && typeof document !== "undefined") {
  sweepReadCache();
  let timer = window.setInterval(sweepReadCache, 15_000);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      sweepReadCache();
      timer = window.setInterval(sweepReadCache, 15_000);
    }
  });
  window.addEventListener("pagehide", () => window.clearInterval(timer), {
    once: true,
  });
}
