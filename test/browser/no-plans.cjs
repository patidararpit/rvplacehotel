const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("fs"),
  assert = require("assert");
(async () => {
  let b = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    }),
    c = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await c.addInitScript(() => {
    let id = "111111111111111111111111",
      bid = "222222222222222222222222",
      u = {
        user_id: id,
        _id: id,
        hotel_id: id,
        branch_id: bid,
        role: "HOTEL_HEAD",
        name: "Audit User",
        email: "audit@example.test",
        permissions: [],
      };
    localStorage.setItem(
      "hotel-auth",
      "test." +
        btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 })) +
        ".test",
    );
    localStorage.setItem("hotel-user", JSON.stringify(u));
    localStorage.setItem("hotel-role", "HOTEL_HEAD");
    localStorage.setItem("hotel-id", id);
    localStorage.setItem("branch-id", bid);
    localStorage.setItem(
      "hotel-data",
      JSON.stringify({
        maxRooms: 1,
        maxUsers: 1,
        maxBranches: 1,
        planName: "Legacy Plan",
        isExpired: true,
        features: [],
      }),
    );
    localStorage.setItem("defaults-initialized-" + bid, "true");
  });
  await c.route("**/api/admin_link/**", async (r) => {
    let p = r.request().url().split("/api/admin_link/")[1],
      data = {};
    if (p === "branch_list")
      data = {
        branches: [
          {
            _id: "222222222222222222222222",
            branch_id: "222222222222222222222222",
            branchName: "Audit Branch",
            branchCode: "AUDIT",
            isActive: true,
          },
        ],
        maxBranches: 1,
        planName: "Legacy Plan",
      };
    if (p === "room_list")
      data = { rooms: [], maxRooms: 1, planName: "Legacy Plan" };
    if (p === "customer_list")
      data = {
        customers: [],
        maxCustomers: 1,
        currentCount: 50,
        planName: "Legacy Plan",
      };
    if (["room_types", "amenities"].includes(p)) data = [];
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data }),
    });
  });
  let page = await c.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const checks = [];
  for (const path of [
    "/app",
    "/app/rooms",
    "/app/customers",
    "/app/branch",
    "/app/bookings",
  ]) {
    await page.goto("http://127.0.0.1:3001" + path);
    await page.waitForTimeout(800);
    let text = await page.locator("body").innerText();
    assert(
      !/Legacy Plan|Plan Restriction|upgrade your plan|Limit Reached|Max: 1\b/.test(
        text,
      ),
      path,
    );
    assert(!text.includes("Something went wrong"));
    checks.push(path + " ignores legacy plan/expiry fields");
    if (path === "/app/rooms") {
      await page
        .getByRole("button", { name: /Add Room/ })
        .first()
        .click();
      await page.waitForURL("**/app/rooms/addroom");
      checks.push("room add navigation unrestricted");
    }
    if (path === "/app/customers") {
      await page
        .getByRole("button", { name: /Add Customer/ })
        .first()
        .click();
      await page.waitForURL("**/app/customers/addcustomer");
      checks.push(
        "customer add navigation unrestricted despite old count 50/max 1",
      );
    }
    if (path === "/app/branch") {
      await page
        .getByRole("button", { name: "Add Branch", exact: true })
        .click();
      await page.getByRole("dialog").waitFor();
      await page
        .getByRole("heading", { name: "Add New Branch", exact: true })
        .waitFor();
      checks.push("branch create dialog opens despite old max 1");
    }
  }
  assert.equal(errors.length, 0);
  let results = { checks, uncaughtErrors: errors };
  fs.writeFileSync(
    "/tmp/rb-browser-no-plans-results.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
