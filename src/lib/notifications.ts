export interface HotelNotification {
  notification_id: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string | null;
  metadata?: { event?: string; bookingId?: string; taskId?: string };
}
export function notificationDestination(
  item: HotelNotification,
):
  | { to: "/app/bookings"; search: { bookingId: string } }
  | { to: "/app/housekeeping"; search: { taskId: string } }
  | null {
  const id = /^[a-f0-9]{24}$/i;
  if (
    item.metadata?.event === "NEW_BOOKING" &&
    id.test(item.metadata.bookingId || "")
  )
    return {
      to: "/app/bookings",
      search: { bookingId: item.metadata.bookingId! },
    };
  if (
    ["CHECKOUT", "HOUSEKEEPING_ASSIGNED", "CLEANING_COMPLETED"].includes(
      item.metadata?.event || "",
    ) &&
    id.test(item.metadata?.taskId || "")
  )
    return {
      to: "/app/housekeeping",
      search: { taskId: item.metadata!.taskId! },
    };
  return null;
}
export const notificationSoundKey = () => {
  try {
    const user = JSON.parse(localStorage.getItem("hotel-user") || "{}");
    return `notification-sound:${localStorage.getItem("hotel-id")}:${user.user_id || user._id || ""}`;
  } catch {
    return "notification-sound:unknown";
  }
};
let audio: AudioContext | undefined;
let buffer: Promise<AudioBuffer> | undefined;
const newestTimes = new Map<string, number>();
const baselines = new Map<string, Set<string>>();
let pending: { key: string; ids: Set<string> } | undefined;
const inboxKey = () => `${notificationSoundKey()}:${localStorage.getItem("branch-id") || "all"}`;

async function playPendingSound() {
  if (!pending || audio?.state !== "running") return;
  const notification = pending;
  pending = undefined;
  if (notification.key !== inboxKey() || localStorage.getItem(notificationSoundKey()) !== "true") return;
  const context = audio;
  buffer ||= fetch(`${import.meta.env?.BASE_URL || "/"}assets/notification.mp3`)
    .then(response => {
      if (!response.ok) throw new Error("Notification audio unavailable");
      return response.arrayBuffer();
    })
    .then(data => context.decodeAudioData(data))
    .catch(error => { buffer = undefined; throw error; });
  const decoded = await buffer;
  if (notification.key !== inboxKey() || localStorage.getItem(notificationSoundKey()) !== "true") return;
  const source = context.createBufferSource();
  source.buffer = decoded;
  source.connect(context.destination);
  source.onended = () => source.disconnect();
  source.start();
}

export async function unlockNotificationAudio() {
  try {
    if (localStorage.getItem(notificationSoundKey()) !== "true") return;
    audio ||= new AudioContext();
    if (audio.state === "suspended") await audio.resume();
    await playPendingSound();
  } catch {
    // A later dashboard gesture can retry a browser-blocked audio context.
  }
}
export async function soundForNewNotifications(items: HotelNotification[], silent = false) {
  try {
    const key = inboxKey();
    const storageKey = `${key}:seen`;
    const previous: string[] = JSON.parse(localStorage.getItem(storageKey) || "[]");
    let seen = baselines.get(key);
    const initialized = Boolean(seen);
    if (!seen) {
      seen = new Set(previous);
      baselines.set(key, seen);
    }
    const newest = newestTimes.get(key) || 0;
    const fresh = items.filter(item => !seen.has(item.notification_id) && !item.isRead
      && (!item.createdAt || new Date(item.createdAt).getTime() >= newest));
    newestTimes.set(key, Math.max(newest, ...items.map(item => new Date(item.createdAt || 0).getTime() || 0)));
    for (const item of items) seen.add(item.notification_id);
    localStorage.setItem(storageKey, JSON.stringify([...seen].slice(-500)));
    if (!silent && pending?.key === key) {
      const unreadIds = new Set(items.filter(item => !item.isRead).map(item => item.notification_id));
      for (const id of pending.ids) if (!unreadIds.has(id)) pending.ids.delete(id);
      if (!pending.ids.size) pending = undefined;
    }
    // Every page load and branch/user switch starts with a silent inbox baseline.
    if (silent) return;
    if (!initialized || localStorage.getItem(notificationSoundKey()) !== "true") {
      pending = undefined;
      return;
    }
    if (fresh.length) pending = { key, ids: new Set([...(pending?.key === key ? pending.ids : []), ...fresh.map(item => item.notification_id)]) };
    await playPendingSound();
  } catch {
    // Browser autoplay, storage, decoding and network failures are non-fatal.
  }
}
