const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const origin = process.env.DASHBOARD_URL || "http://localhost:3000";
const outputDir = process.env.CACHE_TEST_OUTPUT || os.tmpdir();
fs.mkdirSync(outputDir, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const token =
      "cache-test." +
      Buffer.from(
        JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
      ).toString("base64url") +
      ".test";
    await context.addInitScript(
      ({ token }) => {
        if (!localStorage.getItem("hotel-auth")) {
          const user = {
            _id: "111111111111111111111111",
            user_id: "111111111111111111111111",
            name: "Cache Audit",
            email: "audit@example.test",
            role: "HOTEL_HEAD",
            permissions: [],
            hotel_id: "222222222222222222222222",
            branch_id: "333333333333333333333333",
          };
          localStorage.setItem("hotel-auth", token);
          localStorage.setItem("hotel-user", JSON.stringify(user));
          localStorage.setItem("hotel-role", user.role);
          localStorage.setItem("hotel-id", user.hotel_id);
          localStorage.setItem("branch-id", user.branch_id);
          localStorage.setItem("user-permissions", "[]");
        }
      },
      { token },
    );
    const counts = {};
    let version = 1;
    await context.route("**/api/admin_link/**", async (route) => {
      const name = new URL(route.request().url()).pathname.split("/").pop();
      counts[name] = (counts[name] || 0) + 1;
      await new Promise((resolve) => setTimeout(resolve, 80));
      let data = {};
      if (name === "customer_create_update") version++;
      if (name === "customer_list")
        data = {
          customers: [
            {
              _id: "444444444444444444444444",
              name: "Cache Customer " + version,
              mobile: "9999999999",
              email: "cache@example.test",
              customerType: "INDIVIDUAL",
              createdAt: new Date().toISOString(),
            },
          ],
        };
      if (name === "branch_list")
        data = {
          branches: [
            {
              _id: "333333333333333333333333",
              branch_id: "333333333333333333333333",
              branchName: "Cache Branch",
              isActive: true,
            },
          ],
        };
      if (name === "booking_list") data = { bookings: [] };
      if (name === "room_list") data = { rooms: [] };
      if (name === "room_types" || name === "amenities") data = [];
      if (name === "staff_list") data = { staff: [] };
      if (name === "bill_get_list") data = { bills: [], summary: {} };
      if (name === "get_coprate_detail") data = { companies: [] };
      if (name === "get_addon_list") data = { addons: [] };
      if (name === "get_expense_list")
        data = { expenses: [], totalExpense: 0, count: 0 };
      if (name === "get_kitchen_order_list") data = { orders: [] };
      if (name === "get_menu_category_list") data = { categories: [] };
      if (name === "get_menu_item_list") data = { items: [] };
      if (name === "ota_integration_list") data = { integrations: [] };
      if (name === "calendar_summary") data = { days: [], summary: {} };
      if (name === "public_booking_link")
        data = { bookingUrl: "https://example.test/book/a", isActive: true };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data }),
      });
    });
    const page = await context.newPage();
    await page.clock.install();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin + "/app/customers");
    await page.getByText("Cache Customer 1", { exact: true }).first().waitFor();
    const firstCount = counts.customer_list;
    assert.equal(firstCount, 1);
    await page.reload();
    await page.getByText("Cache Customer 1", { exact: true }).first().waitFor();
    await page.waitForTimeout(300);
    assert.equal(
      counts.customer_list,
      firstCount,
      "reload must reuse session cache",
    );
    await page.evaluate(async () => {
      const api = await import("/src/services/Serviceconnection.ts");
      await api.server_post_json(api.create_update_customer, {
        name: "mock change",
      });
    });
    await page.clock.runFor(500);
    await page.getByText("Cache Customer 2", { exact: true }).first().waitFor();
    assert.equal(counts.customer_list, firstCount + 1);
    const beforeManual = counts.customer_list;
    await page.getByRole("button", { name: /refresh/i }).click();
    await page.waitForFunction(() => document.querySelector("button") != null);
    await page.waitForTimeout(250);
    assert.equal(
      counts.customer_list,
      beforeManual + 1,
      "manual refresh bypasses cache",
    );
    const beforeExpiry = counts.customer_list;
    await page.clock.fastForward(151000);
    await page.clock.runFor(500);
    await page.waitForTimeout(300);
    assert.equal(
      counts.customer_list,
      beforeExpiry + 1,
      "expired visible page refreshes",
    );
    await page.screenshot({
      path: path.join(outputDir, "rb-cache-customers.png"),
      fullPage: true,
    });
    const routes = [
      "/app",
      "/app/bookings",
      "/app/rooms",
      "/app/calendar",
      "/app/staff",
      "/app/addons",
      "/app/billing",
      "/app/corporate",
      "/app/expenses",
      "/app/otaIintrigation",
      "/app/reports",
      "/app/kitchen",
      "/app/notifications",
      "/app/online-booking",
      "/app/branch",
    ];
    for (const route of routes) {
      await page.goto(origin + route);
      await page.waitForTimeout(400);
      assert.equal(new URL(page.url()).pathname, route);
      assert(
        !(await page
          .getByText("Something went wrong", { exact: true })
          .count()),
        route,
      );
    }
    // A second tab's successful write invalidates and refreshes this tab too.
    await page.goto(origin + "/app/customers");
    await page.getByText("Cache Customer 2", { exact: true }).first().waitFor();
    const second = await context.newPage();
    await second.goto(origin + "/app");
    await second.waitForTimeout(200);
    await second.evaluate(async () => {
      const api = await import("/src/services/Serviceconnection.ts");
      await api.server_post_json(api.create_update_customer, {
        name: "mock cross tab",
      });
    });
    await page.clock.runFor(500);
    await page.getByText("Cache Customer 3", { exact: true }).first().waitFor();
    assert.equal(errors.length, 0, JSON.stringify(errors));
    const persisted = await page.evaluate(() =>
      sessionStorage.getItem("hotel-api-read-cache:v1"),
    );
    assert(
      persisted &&
        !persisted.includes(token) &&
        !persisted.includes("Authorization"),
    );
    const result = {
      checks: [
        "page reload reuses cached customer data without another list request",
        "successful mutation replaces visible data",
        "manual refresh bypasses fresh cache",
        "150-second expiry refreshes visible data",
        "all 16 read pages render without uncaught browser errors",
        "cross-tab write refreshes original tab",
        "persisted DTO cache excludes token and authorization config",
      ],
      counts,
      uncaughtErrors: errors,
    };
    fs.writeFileSync(
      path.join(outputDir, "rb-cache-browser-results.json"),
      JSON.stringify(result, null, 2),
    );
    console.log(JSON.stringify(result));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
