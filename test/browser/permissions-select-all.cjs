const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const root = require("node:path").resolve(__dirname, "../..");
const id = "0123456789abcdef01234567",
  branchId = "abcdef0123456789abcdef01";
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const results = [];
  fs.mkdirSync(process.env.STAY_TEST_OUTPUT || "/tmp/rb-confirm-browser", {
    recursive: true,
  });
  try {
    for (const kind of ["branch", "staff"]) {
      const source = fs.readFileSync(
        root + "/src/routes/app." + kind + ".index.tsx",
        "utf8",
      );
      const groups = source.slice(
        source.indexOf("const PERMISSION_GROUPS"),
        source.indexOf("const PERMISSIONS"),
      );
      const permissions = [
        ...new Set([...groups.matchAll(/value: "([^"]+)"/g)].map((m) => m[1])),
      ];
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      await context.addInitScript(
        ({ id, branchId }) => {
          const user = {
            _id: id,
            user_id: id,
            name: "Test",
            email: "test@example.test",
            role: "HOTEL_HEAD",
            permissions: [],
            hotel_id: id,
            branch_id: branchId,
          };
          for (const [k, v] of Object.entries({
            "hotel-auth":
              "test." + btoa(JSON.stringify({ exp: 2147483647 })) + ".test",
            "hotel-user": JSON.stringify(user),
            "hotel-role": "HOTEL_HEAD",
            "hotel-id": id,
            "branch-id": branchId,
            "user-permissions": "[]",
            "hotel-name": "Test Hotel",
            "hotel-data": JSON.stringify({ hotelName: "Test Hotel" }),
          }))
            localStorage.setItem(k, v);
        },
        { id, branchId },
      );
      await context.route("**/api/admin_link/**", async (route) => {
        const name = new URL(route.request().url()).pathname.split("/").pop();
        let data = {};
        if (name === "branch_list")
          data = {
            branches: [
              {
                _id: branchId,
                branch_id: branchId,
                branchName: "Test Branch",
                branchCode: "TEST",
                isActive: true,
                admin: {
                  name: "Test Admin",
                  email: "admin@example.test",
                  permissions,
                },
              },
            ],
          };
        if (name === "staff_list")
          data = [
            {
              _id: id,
              user_id: id,
              name: "Test Staff",
              email: "staff@example.test",
              role: "STAFF",
              isActive: true,
              permissions,
            },
            {
              _id: branchId,
              user_id: branchId,
              name: "Protected Admin",
              email: "admin@example.test",
              role: "HOTEL_ADMIN",
              isActive: true,
              permissions,
            },
          ];
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ success: true, data }),
        });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(
        (process.env.DASHBOARD_URL || "http://127.0.0.1:3001") + "/app/" + kind,
      );
      await page
        .getByRole("button", {
          name: kind === "branch" ? "Add Branch" : "Add Staff",
          exact: true,
        })
        .first()
        .click();
      let dialog =
        kind === "branch"
          ? page.getByRole("dialog")
          : page.locator("div.fixed.inset-0").last();
      await dialog.waitFor();
      const all = dialog.getByRole("checkbox", {
        name: "Select All Permissions",
      });
      await all.waitFor();
      assert.equal(await all.isChecked(), false);
      await all.check();
      assert.equal(
        await dialog.locator("input[type=checkbox]:not(:checked)").count(),
        0,
      );
      assert.equal(await all.getAttribute("aria-checked"), "true");
      const boxes = dialog.locator("input[type=checkbox]");
      await boxes.nth(1).uncheck();
      assert.equal(await all.getAttribute("aria-checked"), "mixed");
      assert.equal(await all.evaluate((n) => n.indeterminate), true);
      await all.check();
      await all.uncheck();
      assert.equal(
        await dialog.locator("input[type=checkbox]:checked").count(),
        0,
      );
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      if (kind === "branch") {
        await page
          .locator("tbody tr")
          .first()
          .locator("button[aria-haspopup=menu]")
          .click();
        await page.getByRole("menuitem", { name: "Edit Branch" }).click();
      } else {
        await page.getByText("Test Staff", { exact: true }).click();
        await page
          .getByRole("button", { name: "Edit", exact: true })
          .first()
          .click();
      }
      dialog =
        kind === "branch"
          ? page.getByRole("dialog")
          : page.locator("div.fixed.inset-0").last();
      await dialog.waitFor();
      assert.equal(
        await dialog
          .getByRole("checkbox", { name: "Select All Permissions" })
          .isChecked(),
        true,
      );
      await dialog
        .getByRole("checkbox", { name: "Select All Permissions" })
        .uncheck();
      assert.equal(
        await dialog.locator("input[type=checkbox]:checked").count(),
        0,
      );
      await page.screenshot({
        path:
          (process.env.STAY_TEST_OUTPUT || "/tmp/rb-confirm-browser") +
          "/" +
          kind +
          "-permissions.png",
        fullPage: true,
      });
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      if (kind === "staff") {
        await page.getByText("Protected Admin", { exact: true }).click();
        assert.equal(
          await page
            .getByRole("button", { name: "Edit", exact: true })
            .last()
            .isDisabled(),
          true,
        );
      }
      assert.deepEqual(errors, []);
      results.push({
        kind,
        create: "all/clear/partial PASS",
        edit: "prefilled all/clear PASS",
        permissions: permissions.length,
        roleRestriction:
          kind === "staff"
            ? "protected admin edit disabled PASS"
            : "existing access retained",
      });
      await context.close();
    }
    fs.writeFileSync(
      (process.env.STAY_TEST_OUTPUT || "/tmp/rb-confirm-browser") +
        "/permission-results.json",
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
