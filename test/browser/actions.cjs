const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("fs"),
  assert = require("assert");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await context.addInitScript(() => {
    let u = {
      user_id: "507f1f77bcf86cd799439011",
      name: "Audit User",
      email: "audit@example.test",
      role: "HOTEL_HEAD",
      hotel_id: "507f1f77bcf86cd799439012",
      branch_id: "507f1f77bcf86cd799439013",
    };
    localStorage.setItem(
      "hotel-auth",
      "test." +
        btoa(JSON.stringify({ exp: Date.now() / 1000 + 3600 })) +
        ".test",
    );
    localStorage.setItem("hotel-user", JSON.stringify(u));
    localStorage.setItem("hotel-role", u.role);
    localStorage.setItem("hotel-id", u.hotel_id);
    localStorage.setItem("branch-id", u.branch_id);
  });
  let mode = "validation",
    writes = 0,
    addons = [],
    errors = [],
    calls = {};
  await context.route("**/api/admin_link/**", async (r) => {
    let path = r.request().url().split("/api/admin_link/")[1];
    calls[path] = (calls[path] || 0) + 1;
    let data = {},
      status = 200,
      success = true,
      message;
    if (path === "get_addon_list") data = { addons };
    if (path === "create_update_addon") {
      writes++;
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (mode === "validation") {
        status = 400;
        success = false;
        message = "Addon name already exists";
      } else if (mode === "network") {
        await r.abort("failed");
        return;
      } else {
        let p = r.request().postDataJSON();
        addons = [
          { ...p, addon_id: "addon1", isActive: true, createdAt: "2026-10-06" },
        ];
      }
    }
    if (path === "delete_addon") {
      if (mode === "forbidden") {
        status = 403;
        success = false;
        message = "You do not have permission to delete this addon";
      } else addons = [];
    }
    if (path === "room_list" && mode === "malformed")
      data = { rooms: { bad: true } };
    if (mode === "expired") {
      status = 401;
      success = false;
      message = "Session expired";
    }
    await r.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({ success, data, message }),
    });
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:3001/app/addons");
  await page
    .getByRole("button", { name: "Add Addon", exact: true })
    .first()
    .click();
  let create = page.getByRole("button", { name: "Create Addon", exact: true });
  await create.click();
  assert.equal(writes, 0);
  await page.getByPlaceholder("Enter addon name").fill("Audit Breakfast");
  await page.getByPlaceholder("Enter price", { exact: true }).fill("100");
  await create.evaluate((b) => {
    b.click();
    b.click();
  });
  await page
    .getByRole("alert")
    .filter({ hasText: "Addon name already exists" })
    .first()
    .waitFor();
  assert.equal(writes, 1);
  assert(await create.isEnabled());
  assert.equal(
    await page.getByPlaceholder("Enter addon name").inputValue(),
    "Audit Breakfast",
  );
  mode = "network";
  await create.click();
  await page
    .getByRole("alert")
    .filter({ hasText: /connect to the server/ })
    .first()
    .waitFor();
  assert(await create.isEnabled());
  mode = "success";
  await create.click();
  await page.getByPlaceholder("Enter addon name").waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await page.getByPlaceholder("Enter price", { exact: true }).fill("120");
  mode = "validation";
  await page.getByRole("button", { name: "Update Addon", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Addon name already exists" })
    .first()
    .waitFor();
  mode = "success";
  await page.getByRole("button", { name: "Update Addon", exact: true }).click();
  await page.getByPlaceholder("Enter addon name").waitFor({ state: "hidden" });
  assert.equal(addons[0].price, 120);
  await page
    .getByRole("button", { name: "Delete", exact: true })
    .first()
    .click();
  mode = "forbidden";
  await page.getByRole("button", { name: "Yes, Delete", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: /permission to delete/ })
    .first()
    .waitFor();
  assert(
    await page
      .getByRole("button", { name: "Yes, Delete", exact: true })
      .isEnabled(),
  );
  assert(
    await page.evaluate(() => Boolean(localStorage.getItem("hotel-auth"))),
  );
  mode = "success";
  await page.getByRole("button", { name: "Yes, Delete", exact: true }).click();
  await page
    .getByRole("button", { name: "Yes, Delete", exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(addons.length, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Add Addon", exact: true })
    .first()
    .click();
  await page.waitForTimeout(500);
  await page.screenshot({
    path: "/tmp/rb-dashboard-mobile-modal.png",
    fullPage: true,
  });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  mode = "malformed";
  await page.goto("http://127.0.0.1:3001/app/rooms");
  await page
    .getByRole("alert")
    .filter({ hasText: /unexpected data/ })
    .first()
    .waitFor();
  assert.equal(errors.length, 0);
  mode = "expired";
  await page.goto("http://127.0.0.1:3001/app/addons");
  await page.waitForURL("**/login");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("hotel-auth")),
    null,
  );
  await page.waitForTimeout(500);
  await page.screenshot({
    path: "/tmp/rb-dashboard-login-final.png",
    fullPage: true,
  });
  const result = {
    checks: [
      "empty form prevents request",
      "duplicate submits one write",
      "backend validation visible and input preserved",
      "network error and retry",
      "create success closes and refreshes",
      "edit failure preserves form and retry updates price",
      "403 delete keeps confirmation and session",
      "delete retry success",
      "malformed collection handled",
      "401 clears session and redirects",
      "mobile modal",
    ],
    writes,
    uncaughtErrors: errors,
    mobileOverflow: overflow,
    calls,
  };
  fs.writeFileSync(
    "/tmp/rb-browser-actions-results.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
