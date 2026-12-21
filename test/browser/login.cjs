const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright"),
  fs = require("fs"),
  assert = require("assert");
(async () => {
  let b = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    }),
    c = await b.newContext(),
    mode = "invalid",
    count = 0;
  await c.route("**/api/admin_link/**", async (r) => {
    let data = {},
      success = true,
      status = 200,
      message;
    if (r.request().url().endsWith("/login")) {
      count++;
      if (mode === "invalid") {
        status = 401;
        success = false;
        message = "Invalid email or password";
      } else
        data = {
          token:
            "test." +
            Buffer.from(
              JSON.stringify({ exp: Date.now() / 1000 + 3600 }),
            ).toString("base64") +
            ".test",
          user: {
            user_id: "507f1f77bcf86cd799439011",
            name: "Audit User",
            email: "audit@example.test",
            role: "HOTEL_HEAD",
            permissions: [],
            hotel_id: "507f1f77bcf86cd799439012",
            branch_id: "507f1f77bcf86cd799439013",
          },
        };
    }
    await r.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({ success, data, message }),
    });
  });
  let p = await c.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:3001/login");
  await p.getByPlaceholder("Enter the id").fill("audit@example.test");
  await p
    .getByPlaceholder("Enter password", { exact: true })
    .fill("AuditTest123!");
  await p.getByRole("button", { name: /Sign In/i }).click();
  await p
    .getByRole("alert")
    .filter({ hasText: "Invalid email or password" })
    .first()
    .waitFor();
  assert(await p.getByRole("button", { name: /Sign In/i }).isEnabled());
  mode = "valid";
  await p.getByRole("button", { name: /Sign In/i }).click();
  await p.waitForURL("**/app");
  assert.equal(errors.length, 0);
  assert(
    !(await c.cookies()).some((x) => x.name.toLowerCase().includes("password")),
  );
  await p.goto("http://127.0.0.1:3001/app/kitchen");
  await p.waitForTimeout(1000);
  assert((await p.locator("body").innerText()).includes("Kitchen"));
  assert.equal(await p.locator(".animate-spin").count(), 0);
  let result = {
    checks: [
      "login error remains visible",
      "login retry succeeds and redirects",
      "no password cookie",
      "kitchen empty response loader settles",
    ],
    loginRequests: count,
    uncaughtErrors: errors,
  };
  fs.writeFileSync(
    "/tmp/rb-login-browser-results.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
