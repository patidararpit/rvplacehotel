const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("fs");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  let releaseRooms;
  let roomsStarted;
  const roomsRequested = new Promise((resolve) => {
    roomsStarted = resolve;
  });
  const roomsGate = new Promise((resolve) => {
    releaseRooms = resolve;
  });
  let holdRooms = false;
  await context.route("**/api/admin_link/**", async (route) => {
    const suffix = route.request().url().split("/api/admin_link/")[1];
    if (holdRooms && suffix === "room_list") {
      roomsStarted();
      await roomsGate;
    }
    let data = {};
    if (/room_types|amenities/.test(suffix)) data = [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data }),
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  let errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:3001/login");
  await page.getByRole("button", { name: /sign in/i }).waitFor();
  await page.screenshot({
    path: "/tmp/rb-dashboard-login.png",
    fullPage: true,
  });
  console.log(
    JSON.stringify({
      route: "/login",
      visible: await page.getByRole("button", { name: /sign in/i }).count(),
      errors,
    }),
  );
  await context.addInitScript(() => {
    const u = {
      user_id: "507f1f77bcf86cd799439011",
      _id: "507f1f77bcf86cd799439011",
      name: "Audit User",
      email: "audit@example.test",
      role: "HOTEL_HEAD",
      permissions: [],
      hotel_id: "507f1f77bcf86cd799439012",
      branch_id: "507f1f77bcf86cd799439013",
    };
    const token =
      "test." +
      btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })) +
      ".test";
    localStorage.setItem("hotel-auth", token);
    localStorage.setItem("hotel-user", JSON.stringify(u));
    localStorage.setItem("hotel-role", u.role);
    localStorage.setItem("hotel-id", u.hotel_id);
    localStorage.setItem("branch-id", u.branch_id);
    localStorage.setItem("branch-name", "Audit Branch");
    localStorage.setItem("defaults-initialized-" + u.branch_id, "true");
  });
  if (process.env.NAVIGATION_ONLY) {
    // The URL wins over a leftover saved sidebar path.
    await context.addInitScript(() =>
      sessionStorage.setItem("lastActiveSidebarPath", "/app/reports"),
    );
    await page.goto("http://127.0.0.1:3001/app");
    await page.locator("aside").waitFor();
    await page
      .getByRole("heading", { name: /Dashboard/ })
      .first()
      .waitFor();
    assert.equal(new URL(page.url()).pathname, "/app");
    const sidebar = await page.locator("aside").elementHandle();
    const link = (name) =>
      page.locator("aside").getByRole("link", { name, exact: true });
    await link("Bookings").click();
    await page.waitForURL("**/app/bookings");
    await page
      .getByRole("heading", { name: "Bookings", exact: true })
      .waitFor();
    let releaseChunk;
    const chunkGate = new Promise((resolve) => {
      releaseChunk = resolve;
    });
    await context.route(
      "**/src/routes/app.rooms.index.tsx?tsr-split=*",
      async (route) => {
        await chunkGate;
        await route.continue();
      },
    );
    await page.evaluate(async () => {
      const { clearReadCache } = await import("/src/lib/read-cache.ts");
      clearReadCache(false);
    });
    holdRooms = true;
    await link("Rooms").click();
    const routeLoader = page
      .getByRole("status")
      .filter({ hasText: "Loading page..." });
    await routeLoader.waitFor();
    assert.equal(await page.locator("main").getAttribute("aria-busy"), "true");
    assert.equal(await page.locator("main [inert]").count(), 1);
    assert.equal(await sidebar.evaluate((node) => node.isConnected), true);
    releaseChunk();
    await Promise.race([
      roomsRequested,
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Rooms request did not start")),
          12000,
        ),
      ),
    ]);
    await routeLoader.waitFor({ state: "hidden" });
    assert.ok(
      await page.locator("main .animate-pulse").count(),
      "target page keeps its data-loading skeleton visible",
    );
    assert.equal(
      await page
        .getByRole("heading", { name: "Bookings", exact: true })
        .count(),
      0,
    );
    releaseRooms();
    holdRooms = false;
    await page.getByRole("heading", { name: "Room Management", exact: true }).waitFor();
    assert.equal(await sidebar.evaluate((node) => node.isConnected), true);
    await link("Customers").click();
    await page.waitForURL("**/app/customers");
    await page
      .getByRole("heading", { name: "Customers", exact: true })
      .waitFor();
    await link("Reports").click();
    await page.waitForURL("**/app/reports");
    await page
      .getByRole("heading", { name: "Reports & Analytics", exact: true })
      .waitFor();
    await page.goBack();
    await page.waitForURL("**/app/customers");
    await page
      .getByRole("heading", { name: "Customers", exact: true })
      .waitFor();
    await page.locator("aside").evaluate((aside) => {
      for (const name of ["Rooms", "Customers", "Reports", "Dashboard"]) {
        [...aside.querySelectorAll("a")]
          .find((link) => link.textContent.trim() === name)
          .click();
      }
    });
    await page.waitForURL("**/app");
    await page
      .getByRole("heading", { name: /Dashboard/ })
      .first()
      .waitFor();
    assert.equal(new URL(page.url()).pathname, "/app");
    assert.equal(await page.locator('aside a[aria-current="page"]').count(), 1);
    assert.equal(await sidebar.evaluate((node) => node.isConnected), true);
    assert.deepEqual(errors, []);
    console.log(
      "PASS URL-based sidebar state, instant native pending overlay, inert old content, slow target data skeleton, persistent sidebar, Back and latest-target rapid navigation",
    );
    await browser.close();
    return;
  }
  const routes = [
    "/app",
    "/app/rooms",
    "/app/rooms/addroom",
    "/app/customers",
    "/app/customers/addcustomer",
    "/app/bookings",
    "/app/bookings/checkout",
    "/app/calendar",
    "/app/billing",
    "/app/expenses",
    "/app/staff",
    "/app/branch",
    "/app/corporate",
    "/app/addons",
    "/app/kitchen",
    "/app/online-booking",
    "/app/otaIintrigation",
    "/app/profile",
    "/app/reports",
    "/app/notifications",
    "/app/platform",
    "/book/audit-token",
  ];
  let results = [];
  for (const route of routes) {
    errors = [];
    await page.goto("http://127.0.0.1:3001" + route);
    await page.waitForTimeout(1100);
    const content = await page.locator("body").innerText();
    const row = {
      route,
      errors: [...errors],
      boundary: content.includes("Something went wrong"),
      textLength: content.length,
      hasLoading: /Loading profile/.test(content),
    };
    results.push(row);
    console.log(JSON.stringify(row));
  }
  fs.writeFileSync(
    "/tmp/rb-browser-quick-results.json",
    JSON.stringify(results, null, 2),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
