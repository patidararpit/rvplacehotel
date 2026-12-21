import assert from "node:assert/strict";
import test from "node:test";
import axios from "axios";
import fs from "node:fs";
function storage() {
  const value = {};
  Object.defineProperties(value, {
    getItem: { value: (key) => value[key] ?? null },
    setItem: { value: (key, item) => (value[key] = String(item)) },
    removeItem: { value: (key) => delete value[key] },
    clear: {
      value: () => Object.keys(value).forEach((key) => delete value[key]),
    },
  });
  return value;
}
globalThis.localStorage = storage();
globalThis.sessionStorage = storage();
globalThis.window = new EventTarget();
if (!globalThis.CustomEvent)
  globalThis.CustomEvent = class extends Event {
    constructor(type, options) {
      super(type);
      this.detail = options?.detail;
    }
  };
let requests = [],
  handler;
axios.defaults.adapter = async (config) => {
  requests.push(config);
  return handler(config);
};
const api = await import("@/services/Serviceconnection");
const { queryClient } = await import("@/lib/query-client");
const cache = await import("@/lib/read-cache");
function auth() {
  cache.clearReadCache();
  sessionStorage.clear();
  localStorage.clear();
  localStorage.setItem("hotel-auth", "test-session");
  localStorage.setItem("hotel-user", JSON.stringify({ _id: "test-user" }));
  localStorage.setItem("hotel-role", "HOTEL_ADMIN");
  localStorage.setItem("branch-id", "branch");
  localStorage.setItem("hotel-id", "hotel");
  requests = [];
  queryClient.clear();
  handler = async (config) => ({
    data: { success: true, data: { customers: [] } },
    status: 200,
    statusText: "OK",
    headers: {},
    config,
  });
}
function reject(status, data) {
  handler = (config) =>
    Promise.reject(
      Object.assign(new Error("Request failed"), {
        response: { status, data, config },
        config,
      }),
    );
}
test("hotel endpoint paths remain unchanged and plan endpoints are removed", () => {
  const expected = JSON.parse(
    fs.readFileSync(new URL("./api-contract.json", import.meta.url)),
  );
  for (const [name, suffix] of Object.entries(expected)) {
    if (
      [
        "create_update_plan",
        "delete_plan",
        "get_hotel_plans",
        "buy_plan",
      ].includes(name)
    )
      assert.equal(api[name], undefined, name);
    else
      assert.equal(
        api[name],
        "https://api.test/api/admin_link/" + suffix,
        name,
      );
  }
  assert.equal(
    api.public_create_booking("a/b"),
    "https://api.test/api/admin_link/public/a%2Fb/book",
  );
});
test("POST, body fields, authentication and existing tenant injection are preserved", async () => {
  auth();
  await api.server_post_json(api.customer_list, { customField: "unchanged" });
  assert.equal(requests[0].method, "post");
  assert.equal(requests[0].headers.Authorization, "Bearer test-session");
  assert.deepEqual(JSON.parse(requests[0].data), {
    customField: "unchanged",
    branch_id: "branch",
    hotel_id: "hotel",
  });
  assert.equal(requests[0].timeout, 30000);
});
test("concurrent identical reads deduplicate and subsequent reads reuse the fresh cache", async () => {
  auth();
  const previous = handler;
  handler = async (config) => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    return previous(config);
  };
  await Promise.all([
    api.server_post_json(api.customer_list, {}),
    api.server_post_json(api.customer_list, {}),
  ]);
  assert.equal(requests.length, 1);
  await api.server_post_json(api.customer_list, {});
  assert.equal(requests.length, 1);
});
test("writes are never deduplicated or retried", async () => {
  auth();
  await Promise.all([
    api.server_post_json(api.create_update_customer, { name: "A" }),
    api.server_post_json(api.create_update_customer, { name: "A" }),
  ]);
  assert.equal(requests.length, 2);
  reject(500, { success: false, message: "Internal server error" });
  await assert.rejects(api.server_post_json(api.create_update_customer, {}));
  assert.equal(requests.length, 3);
});
test("HTTP 200 success:false errors reach callers with backend validation text", async () => {
  auth();
  handler = async (config) => ({
    data: { success: false, message: "Email already exists" },
    status: 200,
    headers: {},
    config,
  });
  await assert.rejects(
    api.server_post_json(api.create_update_customer, {}),
    /Email already exists/,
  );
});
test("malformed or null response envelopes reject gracefully", async () => {
  for (const data of [null, "HTML error", [], {}]) {
    auth();
    handler = async (config) => ({ data, status: 200, headers: {}, config });
    await assert.rejects(
      api.server_post_json(api.customer_list, {}),
      /unexpected response/,
    );
  }
});
test("ordinary 403 preserves the session; expired 401 clears private caches", async () => {
  auth();
  reject(403, { success: false, message: "Access denied" });
  await assert.rejects(api.server_post_json(api.customer_list, {}));
  assert.equal(localStorage.getItem("hotel-auth"), "test-session");
  sessionStorage.setItem("report_v2_booking_branch", "private");
  sessionStorage.setItem("bookings-date-tab", "new");
  reject(401, { success: false, message: "Token expired" });
  await assert.rejects(api.server_post_json(api.customer_list, {}));
  assert.equal(localStorage.getItem("hotel-auth"), null);
  assert.equal(sessionStorage.getItem("report_v2_booking_branch"), null);
  assert.equal(sessionStorage.getItem("bookings-date-tab"), "new");
});
test("permission-change responses retain existing logout event behavior", async () => {
  auth();
  let changed = false;
  window.addEventListener("PERMISSION_CHANGED", () => (changed = true), {
    once: true,
  });
  reject(403, { code: "PERMISSION_CHANGED", message: "Permissions changed" });
  await assert.rejects(api.server_post_json(api.customer_list, {}));
  assert.equal(changed, true);
  assert.equal(localStorage.getItem("hotel-auth"), null);
});
test("numeric and upload validation prevents invalid requests", async () => {
  auth();
  await assert.rejects(
    api.server_post_json(api.create_update_customer, { amount: NaN }),
    /finite number/,
  );
  const form = new FormData();
  form.append(
    "image",
    new Blob(["svg"], { type: "image/svg+xml" }),
    "image.svg",
  );
  await assert.rejects(api.server_post_data(api.upload_image, form), /JPEG/);
  assert.equal(requests.length, 0);
});
test("all dashboard read endpoints share cached responses including caller signals", async () => {
  auth();
  for (const name of [
    "dashboard_summary",
    "kitchen_dashboard_summary",
    "calendar_summary",
    "calendar_day_detail",
    "room_list",
    "get_room_types",
    "get_amenities",
    "customer_list",
    "booking_list",
    "booking_preview",
    "get_coprate_detail",
    "bill_get_list",
    "branch_list",
    "staff_list",
    "profile_get",
    "get_menu_category_list",
    "get_menu_item_list",
    "get_kitchen_order_list",
    "get_kitchen_order_details",
    "get_expense_list",
    "get_addon_list",
    "booking_report",
    "revenue_report",
    "customer_report",
    "expense_report",
    "occupancy_report",
    "dashboard_report",
    "ota_integration_list",
    "public_booking_link",
  ]) {
    const before = requests.length;
    await api.server_post_json(
      api[name],
      {},
      { signal: new AbortController().signal },
    );
    await api.server_post_json(
      api[name],
      {},
      { signal: new AbortController().signal },
    );
    assert.equal(requests.length, before + 1, name);
  }
});
test("filters, tenant, branch, user and API origin have distinct cache keys", async () => {
  auth();
  await api.server_post_json(api.customer_list, { page: 1 });
  await api.server_post_json(api.customer_list, { page: 2 });
  localStorage.setItem("branch-id", "other");
  await api.server_post_json(api.customer_list, { page: 1 });
  localStorage.setItem("hotel-id", "other-hotel");
  await api.server_post_json(api.customer_list, { page: 1 });
  localStorage.setItem("hotel-auth", "another-user-session");
  await api.server_post_json(api.customer_list, { page: 1 });
  await api.server_post_json(
    "https://other.test/api/admin_link/customer_list",
    { page: 1 },
  );
  assert.equal(requests.length, 6);
});
test("manual refresh and no-store reads bypass a fresh cache", async () => {
  auth();
  await api.server_post_json(api.customer_list);
  await api.server_post_json(api.customer_list, {}, { cache: "reload" });
  await api.server_post_json(api.customer_list);
  await api.server_post_json(api.customer_list, {}, { cache: "no-store" });
  await api.server_post_json(api.customer_list, {}, { cache: "no-store" });
  assert.equal(requests.length, 4);
});
test("successful writes and uploads invalidate all dependent reads; failed writes preserve cache", async () => {
  auth();
  await api.server_post_json(api.customer_list);
  await api.server_post_json(api.booking_list);
  cache.setPageCache(
    "bookings-page-cache-branch",
    JSON.stringify({ bookings: [] }),
  );
  await api.server_post_json(api.create_update_customer, { name: "Changed" });
  assert.equal(cache.getPageCache("bookings-page-cache-branch"), null);
  await api.server_post_json(api.customer_list);
  await api.server_post_json(api.booking_list);
  assert.equal(requests.length, 5);
  reject(400, { success: false, message: "Invalid field" });
  await assert.rejects(api.server_post_json(api.create_update_customer));
  await api.server_post_json(api.customer_list);
  assert.equal(requests.length, 6);
  handler = async (config) => ({
    data: { success: true, data: {} },
    status: 200,
    headers: {},
    config,
  });
  await api.server_post_data(api.upload_image);
  await api.server_post_json(api.customer_list);
  assert.equal(requests.length, 8);
});
test("cache expires after 150 seconds and removes stored page data", async () => {
  auth();
  const original = Date.now;
  let now = original();
  Date.now = () => now;
  try {
    await api.server_post_json(api.customer_list);
    cache.setPageCache("customers", "[]");
    now += cache.READ_CACHE_TTL - 1;
    await api.server_post_json(api.customer_list);
    assert.equal(requests.length, 1);
    now += 2;
    cache.sweepReadCache();
    assert.equal(sessionStorage.getItem("hotel-api-read-cache:v1"), null);
    assert.equal(cache.getPageCache("customers"), null);
    await api.server_post_json(api.customer_list);
    assert.equal(requests.length, 2);
  } finally {
    Date.now = original;
  }
});
test("aborting one consumer does not cancel another shared read", async () => {
  auth();
  const original = handler;
  handler = async (config) => {
    await new Promise((resolve) => setTimeout(resolve, 30));
    return original(config);
  };
  const controller = new AbortController();
  const first = api.server_post_json(
    api.customer_list,
    {},
    { signal: controller.signal },
  );
  const rejected = assert.rejects(
    first,
    (error) => error.code === "ERR_CANCELED",
  );
  const second = api.server_post_json(api.customer_list);
  await new Promise((resolve) => setTimeout(resolve, 5));
  controller.abort();
  await rejected;
  assert.equal((await second).data.success, true);
  assert.equal(requests.length, 1);
});
test("a read started before a write cannot repopulate the stale cache", async () => {
  auth();
  const original = handler;
  let release;
  handler = async (config) => {
    if (config.url === api.customer_list)
      await new Promise((resolve) => {
        release = resolve;
      });
    return original(config);
  };
  const first = api.server_post_json(api.customer_list);
  const rejected = assert.rejects(
    first,
    (error) => error.code === "ERR_CANCELED",
  );
  for (let attempt = 0; !release && attempt < 100; attempt++)
    await new Promise((resolve) => setTimeout(resolve, 1));
  assert(release, "read must reach the adapter");
  await api.server_post_json(api.create_update_customer);
  release();
  await rejected;
  assert.equal(sessionStorage.getItem("hotel-api-read-cache:v1"), null);
});
test("cached responses are isolated copies and contain no authorization config", async () => {
  auth();
  const first = await api.server_post_json(api.customer_list);
  first.data.data.customers.push({ name: "Local edit" });
  const second = await api.server_post_json(api.customer_list);
  assert.deepEqual(second.data.data.customers, []);
  const stored = sessionStorage.getItem("hotel-api-read-cache:v1");
  assert(!stored.includes("test-session"));
  assert(!stored.includes("Authorization"));
});
test("live public availability and public booking operations are not cached", async () => {
  auth();
  await api.server_post_json(api.public_available_rooms("public"));
  await api.server_post_json(api.public_available_rooms("public"));
  assert.equal(requests.length, 2);
});
test("page caches are scoped, malformed values recover and logout clears all private data", async () => {
  auth();
  cache.setPageCache("customers", "[]");
  localStorage.setItem("branch-id", "new-branch");
  assert.equal(cache.getPageCache("customers"), null);
  sessionStorage.setItem("hotel-page-cache:v1:broken", "null");
  assert.equal(cache.getPageCache("broken"), null);
  assert.equal(sessionStorage.getItem("hotel-page-cache:v1:broken"), null);
  await api.server_post_json(api.customer_list);
  api.clearAllAuthData();
  assert.equal(sessionStorage.getItem("hotel-api-read-cache:v1"), null);
});
test("LAN HTTP browsers without Web Crypto still get an isolated cache scope", async () => {
  auth();
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: undefined,
  });
  localStorage.setItem("hotel-auth", "lan-test-session");
  try {
    assert.match(await cache.getReadCacheScope(), /^[a-f0-9]{64}$/);
    await api.server_post_json(api.customer_list);
    await api.server_post_json(api.customer_list);
    assert.equal(requests.length, 1);
  } finally {
    Object.defineProperty(globalThis, "crypto", original);
  }
});
test.after(() => {
  cache.clearReadCache();
  queryClient.clear();
});
