import { calculateDailyBillingDays as computeDailyBillingDays } from "../../rb_backend/src/utils/billingCycle.js";
import test from "node:test";
import assert from "node:assert/strict";
import {
  getBookingBillingDays,
  computeHourlyBillingHours,
  isEarlyDeparture,
} from "../src/lib/stay-billing.ts";
const checkInDate = "2026-10-06T17:00:00+05:30";
const checkOutDate = "2026-10-09T10:00:00+05:30";
const actualCheckOut = "2026-10-06T19:00:00+05:30";
test("invoice fallback bills early departure one night and normal exact cutoff four", () => {
  assert.equal(computeDailyBillingDays(checkInDate, actualCheckOut), 1);
  assert.equal(computeDailyBillingDays(checkInDate, checkOutDate), 4);
  assert.equal(computeDailyBillingDays(checkInDate, checkOutDate, "10:00"), 4);
  assert.equal(
    computeDailyBillingDays(checkInDate, "2026-10-09T10:00:00.001+05:30"),
    4,
  );
  assert.equal(
    computeDailyBillingDays(
      checkInDate,
      "2026-10-07T18:00:00+05:30",
      "06:00 PM",
    ),
    2,
  );
});
test("hourly fallback keeps minimum one hour and existing 15-minute grace", () => {
  for (const [minutes, hours] of [
    [0, 1],
    [75, 1],
    [76, 2],
    [135, 2],
    [136, 3],
  ]) {
    assert.equal(
      computeHourlyBillingHours(
        checkInDate,
        new Date(new Date(checkInDate).getTime() + minutes * 60000),
      ),
      hours,
    );
  }
});
test("only checked-in guests have checkout actions; departed guests use actual date", () => {
  assert.equal(
    isEarlyDeparture(
      { checkOutDate, bookingStatus: "BOOKED" },
      new Date(actualCheckOut),
    ),
    false,
  );
  assert.equal(
    isEarlyDeparture(
      { checkOutDate, bookingStatus: "CHECKED_IN" },
      new Date(actualCheckOut),
    ),
    true,
  );
  assert.equal(
    isEarlyDeparture(
      { checkOutDate, bookingStatus: "CHECKED_IN" },
      new Date(checkOutDate),
    ),
    false,
  );
  assert.equal(
    isEarlyDeparture(
      { checkOutDate, bookingStatus: "CHECKED_OUT", actualCheckOut },
      new Date("2030-01-01"),
    ),
    true,
  );
  assert.equal(
    isEarlyDeparture({
      checkOutDate,
      bookingStatus: "CHECKED_OUT",
      actualCheckOut: checkOutDate,
    }),
    false,
  );
  assert.equal(
    isEarlyDeparture({
      checkOutDate,
      bookingStatus: "CANCELLED",
      actualCheckOut,
    }),
    false,
  );
});

test("booking display prioritizes API counts and waits for missing server calculations", () => {
  const booking = {
    bookingStatus: "BOOKED",
    checkInDate: "2026-10-06T14:00:00+05:30",
    checkOutDate: "2026-10-07T10:00:00+05:30",
  };
  assert.equal(getBookingBillingDays(booking), 0);
  assert.equal(
    getBookingBillingDays({
      ...booking,
      billingDays: 5,
      billing: { billingDays: 4 },
      bill: { billingDays: 3 },
    }),
    5,
  );
  assert.equal(
    getBookingBillingDays({
      ...booking,
      billing: { billingDays: 4 },
      bill: { billingDays: 3 },
    }),
    4,
  );
  assert.equal(
    getBookingBillingDays({ ...booking, bill: { billingDays: 3 } }),
    3,
  );
  assert.equal(
    getBookingBillingDays({
      ...booking,
      bookingStatus: "CHECKED_OUT",
      actualCheckOut: "2026-10-06T20:00:00+05:30",
    }),
    0,
  );
  assert.equal(
    getBookingBillingDays({
      ...booking,
      billingDays: NaN,
      billing: { billingDays: 0 },
    }),
    0,
  );
});

test("canonical daily billing handles cutoff, timezone and month/year boundaries", async () => {
  const { calculateDailyBillingDays, getDailyOccupiedDateKeys } =
    await import("../../rb_backend/src/utils/billingCycle.js");
  for (const [start, end, days] of [
    ["2026-10-06T14:00:00+05:30", "2026-10-06T20:00:00+05:30", 1],
    ["2026-10-06T14:00:00+05:30", "2026-10-07T09:59:00+05:30", 1],
    ["2026-10-06T14:00:00+05:30", "2026-10-07T10:00:00+05:30", 2],
    ["2026-10-06T14:00:00+05:30", "2026-10-07T10:01:00+05:30", 2],
    ["2026-10-06T14:00:00+05:30", "2026-10-08T10:00:00+05:30", 3],
  ]) {
    assert.equal(computeDailyBillingDays(start, end), days);
    assert.equal(calculateDailyBillingDays(start, end), days);
    assert.equal(getDailyOccupiedDateKeys(start, end).length, days);
  }
  for (const cutoff of ["10:00 AM", "10:00", "06:00 PM", "12:00 AM", "invalid"])
    for (const start of [
      "2026-10-31T08:30:00Z",
      "2026-12-31T08:30:00Z",
      "2028-02-28T08:30:00Z",
    ])
      for (let minutes = 0; minutes <= 3000; minutes += 7) {
        const end = new Date(new Date(start).getTime() + minutes * 60000);
        assert.equal(
          computeDailyBillingDays(start, end, cutoff),
          calculateDailyBillingDays(start, end, cutoff),
        );
      }
});

test("police register uses exact columns, IST dates, multiple rooms and actual checkout only", async () => {
  const { registerCells, policeRegisterColumns, guestRegisterCSV } =
    await import("../src/lib/guest-register.ts");
  const row = {
    name: "Harish Jhawar",
    arrivingFrom: "Thane",
    actualCheckIn: "2026-10-07T12:58:00+05:30",
    purpose: "Tour",
    mobile: "9029394129",
    idProofNumber: "310040633130",
    rooms: ["504"],
    destination: "Mumbai",
    actualCheckOut: "2026-10-08T11:30:00+05:30",
    bookingStatus: "CHECKED_OUT",
  };
  assert.deepEqual(policeRegisterColumns, [
    "NAME",
    "COMING FROM",
    "C.IN DATE",
    "PURPOSE",
    "MOBILE NO.",
    "ID NO.",
    "ROOM NO.",
    "GOING TO",
    "C.OUT DATE",
  ]);
  assert.deepEqual(registerCells(row), [
    "Harish Jhawar",
    "Thane",
    "07-10-2026 12:58",
    "Tour",
    "9029394129",
    "310040633130",
    "504",
    "Mumbai",
    "08-10-2026 11:30",
  ]);
  assert.equal(
    registerCells({ ...row, rooms: ["501", "503", "504", "505"] })[6],
    "501, 503, 504, 505",
  );
  assert.equal(
    registerCells({
      ...row,
      bookingStatus: "CHECKED_IN",
      actualCheckOut: null,
      checkOutDate: "2026-10-09T10:00:00+05:30",
    })[8],
    "Currently Staying",
  );
  assert.equal(
    registerCells({
      ...row,
      actualCheckOut: null,
      checkOutDate: "2026-10-09T10:00:00+05:30",
    })[8],
    "Departure not recorded",
  );
  assert.equal(
    registerCells({
      ...row,
      bookingStatus: "BOOKED",
      actualCheckIn: null,
      checkInDate: "2026-10-07T12:58:00+05:30",
      actualCheckOut: null,
    })[2],
    "Planned: 07-10-2026 12:58",
  );
  assert.match(
    guestRegisterCSV([{ ...row, name: '=HYPERLINK("unsafe")' }]),
    /'=/,
  );
});

test('notification links use the exact booking or housekeeping record and ignore unrelated destinations', async () => {
  const { notificationDestination } = await import('../src/lib/notifications.ts');
  const bookingId = '0123456789abcdef01234567', taskId = 'abcdef0123456789abcdef01';
  assert.deepEqual(notificationDestination({ metadata: { event: 'NEW_BOOKING', bookingId } }), { to: '/app/bookings', search: { bookingId } });
  for (const event of ['CHECKOUT', 'HOUSEKEEPING_ASSIGNED', 'CLEANING_COMPLETED']) assert.deepEqual(notificationDestination({ metadata: { event, taskId } }), { to: '/app/housekeeping', search: { taskId } });
  assert.equal(notificationDestination({ metadata: { event: 'NEW_BOOKING', bookingId: 'https://unrelated.example' } }), null);
  assert.equal(notificationDestination({ metadata: { event: 'UNKNOWN', taskId } }), null);
});

test('notification sound requires opt-in and a gesture; new events play once, including after an empty inbox', async t => {
  const previousStorage = globalThis.localStorage, previousAudio = globalThis.AudioContext, previousFetch = globalThis.fetch;
  const stored = new Map([['hotel-id', 'hotel'], ['hotel-user', '{"_id":"staff"}']]);
  globalThis.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)) };
  let tones = 0, blocked = true, audioInstance;
  class Audio {
    constructor() { audioInstance = this; }
    state = 'suspended'; currentTime = 0; destination = {};
    async resume() { if (blocked) throw new Error('Autoplay blocked'); this.state = 'running'; }
    decodeAudioData() { return Promise.resolve({}); }
    createBufferSource() { return { connect() {}, disconnect() {}, start() { tones++; } }; }
    createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
  }
  globalThis.AudioContext = Audio;
  globalThis.fetch = async url => { assert.equal(url, "/assets/notification.mp3"); return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) }; };
  t.after(() => { globalThis.localStorage = previousStorage; globalThis.AudioContext = previousAudio; globalThis.fetch = previousFetch; });
  const { soundForNewNotifications, notificationSoundKey, unlockNotificationAudio } = await import('../src/lib/notifications.ts');
  stored.set(notificationSoundKey(), 'true');
  stored.set(`${notificationSoundKey()}:all:seen`, JSON.stringify(["previous-session"]));
  await soundForNewNotifications([]);
  const item = { notification_id: 'first', isRead: false, metadata: { event: 'NEW_BOOKING' } };
  await soundForNewNotifications([item]); assert.equal(tones, 0);
  await unlockNotificationAudio(); assert.equal(tones, 0);
  blocked = false;
  await unlockNotificationAudio(); assert.equal(tones, 1);
  await soundForNewNotifications([item]); assert.equal(tones, 1);
  stored.set(notificationSoundKey(), 'false');
  await soundForNewNotifications([{ ...item, notification_id: 'muted', metadata: { event: 'CHECKOUT' } }]); assert.equal(tones, 1);
  stored.set(notificationSoundKey(), 'true');
  await soundForNewNotifications([{ ...item, notification_id: 'muted', metadata: { event: 'CHECKOUT' } }]); assert.equal(tones, 1);
  await soundForNewNotifications([{ ...item, notification_id: 'read', isRead: true }]); assert.equal(tones, 1);
  await soundForNewNotifications([{ ...item, notification_id: 'checkout-new', metadata: { event: 'CHECKOUT' } }]); assert.equal(tones, 2);
  await soundForNewNotifications([{ ...item, notification_id: 'checkout-new', metadata: { event: 'CHECKOUT' } }]); assert.equal(tones, 2);
  await soundForNewNotifications([{ ...item, notification_id: 'generic-new', metadata: {} }, { ...item, notification_id: 'generic-new-2', metadata: {} }]); assert.equal(tones, 3);
  await soundForNewNotifications([{ ...item, notification_id: 'generic-new', metadata: {} }]); assert.equal(tones, 3);
  await soundForNewNotifications([{ ...item, notification_id: 'new-dated', createdAt: '2026-11-02T10:00:00Z' }]); assert.equal(tones, 4);
  await soundForNewNotifications([{ ...item, notification_id: 'backfilled-old', createdAt: '2026-11-01T10:00:00Z' }]); assert.equal(tones, 4);
  await soundForNewNotifications([{ ...item, notification_id: 'older-page', createdAt: '2026-11-02T10:00:00Z' }], true); assert.equal(tones, 4);
  audioInstance.state = 'suspended';
  await soundForNewNotifications([{ ...item, notification_id: 'cleared-before-unlock', createdAt: '2026-11-02T11:00:00Z' }]);
  await soundForNewNotifications([]);
  await unlockNotificationAudio(); assert.equal(tones, 4);
  stored.set('branch-id', 'another');
  await soundForNewNotifications([{ ...item, notification_id: 'old-other-branch' }]); assert.equal(tones, 4);
});
