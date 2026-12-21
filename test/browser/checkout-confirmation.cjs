const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const origin = process.env.DASHBOARD_URL || "http://127.0.0.1:3001";
const output = process.env.STAY_TEST_OUTPUT || "/tmp/rb-stay-browser";
fs.mkdirSync(output, { recursive: true });
const id = "0123456789abcdef01234567",
  branchId = "abcdef0123456789abcdef01";
const defaultScheduledIn = "2026-10-06T08:30:00.000Z",
  defaultScheduledOut = "2026-10-07T04:30:00.000Z",
  earlyOut = "2026-10-06T13:30:00.000Z";
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const results = [];
  try {
    for (const scenario of [
      "same-day",
      "manual-nine",
      "before-cutoff",
      "after-cutoff",
      "next-cutoff",
      "exact-cutoff",
      "late-noon",
      "next-noon",
      "early-hourly",
      "early-daily-retry",
      "eleven-cutoff",
      "first-click",
    ]) {
      if (
        process.env.CHECKOUT_SCENARIO &&
        process.env.CHECKOUT_SCENARIO !== scenario
      )
        continue;
      const firstClick = scenario === "first-click";
      const eleven = scenario === "eleven-cutoff" || firstClick;
      const scheduledIn = eleven
        ? "2026-10-14T04:55:00.000Z"
        : defaultScheduledIn;
      const scheduledOut = eleven
        ? "2026-10-16T05:30:00.000Z"
        : defaultScheduledOut;
      const rate = eleven ? 1500 : 1200;
      const cutoff = eleven ? "11:00 AM" : "10:00 AM";
      const hourly = scenario === "early-hourly",
        booked = false;
      const selections = {
        "same-day": "2026-10-06T10:30:00.000Z",
        "manual-nine": "2026-10-07T03:30:00.000Z",
        "exact-cutoff": "2026-10-07T04:30:00.000Z",
        "before-cutoff": "2026-10-07T04:29:00.000Z",
        "after-cutoff": "2026-10-07T04:31:00.000Z",
        "next-cutoff": "2026-10-08T04:30:00.000Z",
        "late-noon": "2026-10-07T06:30:00.000Z",
        "next-noon": "2026-10-08T06:30:00.000Z",
        "early-hourly": "2026-10-06T09:45:00.000Z",
        "early-daily-retry": earlyOut,
        "eleven-cutoff": "2026-10-15T05:30:00.000Z",
        "first-click": "2026-10-15T05:30:00.000Z",
      };
      const selected = selections[scenario];
      const normal = new Date(selected) >= new Date(scheduledOut);
      const retry = scenario === "early-daily-retry";
      const now = selected;
      const nights = hourly
        ? 0
        : ["next-noon", "next-cutoff"].includes(scenario)
          ? 3
          : [
                "late-noon",
                "exact-cutoff",
                "after-cutoff",
                "eleven-cutoff",
                "first-click",
              ].includes(scenario)
            ? 2
            : 1;
      const amount = hourly ? 300 : nights * rate;
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        timezoneId: "America/New_York",
      });
      await context.addInitScript(
        ({ id, branchId, cutoff }) => {
          const token =
            "stay-test." + btoa(JSON.stringify({ exp: 2147483647 })) + ".test";
          const user = {
            _id: id,
            user_id: id,
            name: "Stay Audit",
            email: "audit@example.test",
            role: "HOTEL_HEAD",
            permissions: [],
            hotel_id: id,
            branch_id: branchId,
          };
          const entries = {
            "hotel-auth": token,
            "hotel-user": JSON.stringify(user),
            "hotel-role": "HOTEL_HEAD",
            "hotel-id": id,
            "branch-id": branchId,
            "user-permissions": "[]",
            "hotel-name": "Stay Test Hotel",
            "hotel-data": JSON.stringify({
              hotelName: "Stay Test Hotel",
              gstNumber: "",
              checkOutTime: cutoff,
            }),
          };
          for (const [key, value] of Object.entries(entries))
            localStorage.setItem(key, value);
        },
        { id, branchId, cutoff },
      );
      const booking = {
        _id: id,
        booking_id: id,
        bookingNumber: "STAY-TEST",
        billingDays: hourly ? 0 : 2,
        bookingStatus: booked ? "BOOKED" : "CHECKED_IN",
        bookingType: hourly ? "HOURLY" : "DAILY",
        checkInDate: scheduledIn,
        checkOutDate: scheduledOut,
        actualCheckIn: booked ? null : scheduledIn,
        actualCheckOut: null,
        billingCutoffTime: cutoff,
        hourlyRate: 300,
        paidAmount: 3600,
        totalAmount: 3600,
        pendingAmount: 0,
        customerId: {
          _id: id,
          name: "Stay Test Guest",
          customerType: "INDIVIDUAL",
          mobile: "0000000000",
        },
        roomId: {
          _id: id,
          roomNumber: "101",
          roomType: "Deluxe",
          rentPerNight: 1800,
          hourlyRate: 700,
        },
        billing: {
          bookingType: hourly ? "HOURLY" : "DAILY",
          billingDays: 3,
          billingHours: 72,
          ratePerNight: 1800,
          hourlyRate: 700,
          actualCheckIn: scheduledIn,
          actualCheckOut: scheduledOut,
        },
      };
      const bill = {
        bill_id: id,
        billNumber: "BILL-STAY-TEST",
        booking_id: id,
        bookingType: booking.bookingType,
        billingMode: "INDIVIDUAL",
        billingType: "INDIVIDUAL",
        billingDays: nights,
        billingHours: hourly ? 1 : 0,
        roomRatePerDay: hourly ? 0 : rate,
        roomRatePerHour: hourly ? 300 : 0,
        roomAmount: amount,
        foodAmount: 0,
        extraAmount: 0,
        extras: [],
        discount: 0,
        discountType: "PERCENTAGE",
        discountAmount: 0,
        subTotal: amount,
        grandTotal: amount,
        paidAmount: 3600,
        pendingAmount: 0,
        refundDue: 3600 - amount,
        gstAmount: 0,
        gstPercent: 0,
        gstType: "NONE",
        isGstInvoice: false,
        paymentStatus: "PAID",
        billStatus: "PAID",
        paymentMode: "ADVANCE",
        paymentDetails: [
          {
            mode: "ADVANCE",
            amount: 3600,
            transactionId: "PREVIOUS_ADVANCE",
            date: scheduledIn,
          },
        ],
        checkInDate: scheduledIn,
        checkOutDate: scheduledOut,
        actualCheckIn: scheduledIn,
        actualCheckOut: now,
        billingCutoffTime: cutoff,
        checkoutType: normal ? "NORMAL" : "EARLY",
        isEarlyCheckout: !normal,
      };
      if (retry) {
        booking.paidAmount = 500;
        bill.paidAmount = 500;
        bill.pendingAmount = 700;
        bill.refundDue = 0;
        bill.paymentDetails[0].amount = 500;
      }
      const requests = [],
        errors = [];
      await context.route("**/api/admin_link/**", async (route) => {
        const name = new URL(route.request().url()).pathname.split("/").pop();
        const payload = route.request().postDataJSON() || {};
        requests.push({ name, payload });
        let data = {};
        if (name === "booking_list") data = { bookings: [booking] };
        if (name === "booking_preview") {
          if (firstClick)
            await new Promise((resolve) => setTimeout(resolve, 1500));
          const { calculateBookingStay } =
            await import("../../../rb_backend/src/utils/bookingBilling.js");
          data = calculateBookingStay(
            booking,
            { rentPerNight: rate, hourlyRate: 300 },
            { checkOutTime: cutoff },
            new Date(payload.checkout_at),
          );
        }
        if (name === "branch_list")
          data = {
            branches: [
              {
                _id: branchId,
                branch_id: branchId,
                branchName: "Stay Test Branch",
                isActive: true,
              },
            ],
          };
        if (name === "bill_create_update") {
          if (payload.paymentDetails) {
            await new Promise((resolve) => setTimeout(resolve, 400));
            bill.paymentDetails = payload.paymentDetails;
            bill.paidAmount = payload.paidAmount;
            bill.pendingAmount = Math.max(0, amount - bill.paidAmount);
            bill.refundDue = Math.max(0, bill.paidAmount - amount);
          }
          data = bill;
        }
        if (
          retry &&
          name === "booking_check_out" &&
          requests.filter((item) => item.name === "booking_check_out")
            .length === 1
        ) {
          return route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({
              success: false,
              message: "Test checkout retry required",
            }),
          });
        }
        if (name === "booking_check_out") {
          await new Promise((resolve) => setTimeout(resolve, 400));
          booking.bookingStatus = "CHECKED_OUT";
          booking.actualCheckOut = now;
          booking.bill = { ...bill, _id: id };
          data = {
            booking: {
              ...booking,
              bookingStatus: "CHECKED_OUT",
              actualCheckOut: now,
            },
            bill: { ...bill, _id: id },
            actualCheckOut: now,
            checkoutType: bill.checkoutType,
            isEarlyCheckout: bill.isEarlyCheckout,
            billing: {
              bookingType: booking.bookingType,
              billingDays: nights,
              billingHours: hourly ? 1 : 0,
              ratePerNight: rate,
              hourlyRate: 300,
              actualCheckIn: scheduledIn,
              actualCheckOut: now,
            },
          };
        }
        if (name === "profile_get")
          data = {
            ...booking,
            hotel: { hotel_id: id, hotelName: "Stay Test Hotel" },
            user: { _id: id, role: "HOTEL_HEAD" },
          };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            message: "Test response",
            data,
          }),
        });
      });
      if (firstClick) {
        await context.addInitScript(() => {
          window.__checkoutNavigations = [];
          const push = history.pushState.bind(history);
          history.pushState = (data, title, url) => {
            if (String(url).includes("/bookings/checkout"))
              window.__checkoutNavigations.push(String(url));
            return push(data, title, url);
          };
        });
        await context.route(
          "**/src/routes/app.bookings.checkout.tsx?tsr-split=*",
          async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 900));
            await route.continue();
          },
        );
      }
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date("2026-10-07T06:30:00Z"));
      await page.goto(origin + "/app/bookings");
      try {
        await page.getByRole("tab", { name: /In house/ }).click();
      } catch (error) {
        console.error(
          "Page:",
          page.url(),
          await page.locator("body").innerText(),
          errors,
        );
        throw error;
      }
      await page.getByText("STAY-TEST", { exact: true }).first().waitFor();
      await page.waitForTimeout(1000);
      fs.writeFileSync(
        output + "/list-debug.txt",
        await page.locator("body").innerText(),
      );
      await page.screenshot({ path: output + "/list.png", fullPage: true });
      await page
        .getByRole("button", { name: /^(Early check-out|Check out)$/ })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert.equal(
        await dialog.getByLabel("Checkout Date").inputValue(),
        "2026-10-07",
      );
      assert.equal(
        await dialog.getByLabel("Checkout Time").inputValue(),
        "12:00:00",
      );
      assert.equal(
        requests.filter(
          (r) =>
            r.name === "bill_create_update" || r.name === "booking_check_out",
        ).length,
        0,
      );
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      assert.ok(!page.url().includes("checkout?"));
      await page
        .getByRole("button", { name: /^(Early check-out|Check out)$/ })
        .first()
        .click();
      await dialog.getByLabel("Checkout Date").fill("2026-10-06");
      await dialog.getByLabel("Checkout Time").fill("13:00:00");
      await dialog
        .getByRole("button", { name: "Continue to Checkout" })
        .click();
      await dialog
        .getByRole("alert")
        .getByText("Checkout cannot be before check-in.")
        .waitFor();
      assert.equal(
        requests.filter((r) => r.name === "booking_check_out").length,
        0,
      );
      const wall = new Date(
        new Date(selected).getTime() + 330 * 60000,
      ).toISOString();
      await dialog.getByLabel("Checkout Date").fill(wall.slice(0, 10));
      if (eleven && !firstClick) {
        await dialog.getByLabel("Checkout Time").fill("10:59:59");
        await dialog.getByText("1 Billing Day", { exact: true }).waitFor();
      }
      await dialog.getByLabel("Checkout Time").fill(wall.slice(11, 19));
      if (firstClick) {
        const confirmButton = await dialog
          .getByRole("button", { name: "Continue to Checkout" })
          .elementHandle();
        assert.equal(
          await confirmButton.isEnabled(),
          true,
          "preview must not gate the first click",
        );
        await confirmButton.evaluate((button) => {
          button.click();
          button.click();
        });
        await dialog
          .getByText("Opening checkout...", { exact: true })
          .waitFor();
        assert.equal(await confirmButton.isDisabled(), true);
      } else {
        await dialog
          .getByText(
            hourly
              ? "1 Billing Hour"
              : `${nights} Billing Day${nights === 1 ? "" : "s"}`,
            { exact: true },
          )
          .waitFor();
        if (eleven)
          await dialog
            .getByText("Room: ₹1500 × 2 = ₹3000", { exact: true })
            .waitFor();
        await dialog
          .getByRole("button", { name: "Continue to Checkout" })
          .click();
      }
      await page.waitForURL("**/app/bookings/checkout?**");
      assert.equal(
        new URL(page.url()).searchParams.get("checkoutAt"),
        selected,
      );
      if (firstClick)
        assert.equal(
          await page.evaluate(() => window.__checkoutNavigations.length),
          1,
        );
      if (booked) {
        await page
          .getByText(/Only CHECKED_IN bookings can be checked out/)
          .first()
          .waitFor();
        assert.equal(
          requests.filter(
            (item) =>
              item.name === "bill_create_update" ||
              item.name === "booking_check_out",
          ).length,
          0,
        );
      } else {
        const checkout = page.getByRole("button", {
          name: normal ? /Proceed to Check-Out/ : /Proceed with Early Checkout/,
        });
        await checkout.waitFor();
        if (retry) {
          await page.getByPlaceholder(/Amount \(Remaining:/).fill("700");
          await page
            .getByRole("button", { name: "Add ₹700", exact: true })
            .click();
        }
        await page.waitForFunction(() =>
          [...document.querySelectorAll("button")].some(
            (button) =>
              /Proceed (with Early Checkout|to Check-Out)/.test(
                button.textContent,
              ) && !button.disabled,
          ),
        );
        await page.waitForFunction(
          (expected) =>
            document.body.innerText
              .replaceAll(",", "")
              .includes("₹" + expected),
          amount,
        );
        const text = await page.locator("body").innerText();
        fs.writeFileSync(output + "/" + scenario + "-preview.txt", text);
        fs.writeFileSync(
          output + "/" + scenario + "-requests.json",
          JSON.stringify(requests, null, 2),
        );
        assert.ok(
          text.includes(hourly ? "1 hour" : `${nights} day`),
          text.slice(-2000),
        );
        assert.ok(
          text.replaceAll(",", "").includes("₹" + amount),
          "preview must use server rate and amount",
        );
        if (!normal && !retry)
          assert.ok(text.includes("Refund Due / Excess Advance"));
        const checkoutButton = await checkout.elementHandle();
        await checkoutButton.evaluate((button) => {
          button.click();
          button.click();
        });
        await page
          .getByRole("status")
          .filter({ hasText: "Processing check-out..." })
          .waitFor();
        assert.equal(await checkoutButton.isDisabled(), true);
        if (retry) {
          await page
            .getByText("Test checkout retry required", { exact: true })
            .first()
            .waitFor();
          await page.waitForFunction(() =>
            [...document.querySelectorAll("button")].some(
              (button) =>
                /Proceed with Early Checkout/.test(button.textContent) &&
                !button.disabled,
            ),
          );
          await checkout.click();
        }
        await page.waitForTimeout(1200);
        fs.writeFileSync(
          output + "/" + scenario + "-debug.json",
          JSON.stringify(
            { text: await page.locator("body").innerText(), requests, errors },
            null,
            2,
          ),
        );
        const invoice = page.locator("#invoice-print-portal");
        await invoice
          .getByText("BILL-STAY-TEST", { exact: true })
          .waitFor({ timeout: 10000 });
        const actualLabel = invoice.getByText("Actual Check-Out:", {
          exact: true,
        });
        const actualText = await actualLabel.locator("..").innerText();
        const expectedTime = new Date(selected).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
        assert.ok(actualText.includes(expectedTime), actualText);
        const roomTable = invoice.locator("table").filter({
          has: page.getByRole("columnheader", { name: "ROOM NO." }),
        });
        const cells = await roomTable
          .locator("tbody tr")
          .first()
          .locator("td")
          .allTextContents();
        assert.equal(cells[4], hourly ? "1" : String(nights));
        assert.equal(
          Number(cells[5].replace(/[^0-9.]/g, "")),
          hourly ? 300 : rate,
        );
        assert.equal(Number(cells[6].replace(/[^0-9.]/g, "")), amount);
        assert.equal(
          await invoice.getByText("Actual Check-Out:", { exact: true }).count(),
          1,
        );
        assert.equal(
          await invoice
            .getByText("Planned Check-Out:", { exact: true })
            .count(),
          1,
        );
        assert.equal(
          await invoice.getByText("Early Checkout", { exact: true }).count(),
          normal ? 0 : 1,
        );
        await page.emulateMedia({ media: "print" });
        assert.equal(
          await invoice
            .getByText("Actual Check-Out:", { exact: true })
            .isVisible(),
          true,
        );
        assert.equal(
          await invoice
            .getByText("Planned Check-Out:", { exact: true })
            .isVisible(),
          true,
        );
        await page.pdf({
          path: output + "/" + scenario + ".pdf",
          format: "A4",
          printBackground: true,
        });
        await page.emulateMedia({ media: "screen" });
        await page.screenshot({
          path: output + "/" + scenario + ".png",
          fullPage: true,
        });
        for (const item of requests.filter(
          (r) =>
            r.name === "bill_create_update" || r.name === "booking_check_out",
        ))
          assert.equal(item.payload.checkout_at, selected);
        const finalSave = requests
          .filter((item) => item.name === "bill_create_update")
          .at(-1);
        assert.equal(
          finalSave.payload.paidAmount,
          retry ? 1200 : 3600,
          "excess advance must stay recorded",
        );
        assert.equal(
          requests.filter((item) => item.name === "booking_check_out").length,
          retry ? 2 : 1,
        );
        if (retry)
          assert.equal(
            finalSave.payload.paymentDetails.filter(
              (payment) => payment.amount === 700,
            ).length,
            1,
          );
        assert.equal(
          requests.filter((item) => item.name === "booking_check_out")[0]
            .payload.actualCheckOut,
          undefined,
        );
        assert.equal(
          requests.filter((item) => item.name === "booking_check_out")[0]
            .payload.earlyCheckout,
          undefined,
        );
      }
      if (eleven) {
        await page
          .getByRole("button", { name: "Close", exact: true })
          .last()
          .click();
        await page.waitForURL("**/app/bookings");
        assert.equal(new URL(page.url()).search, "");
        await page.getByRole("tab", { name: /Past/ }).click();
        await page.getByText("CHECKED OUT", { exact: true }).waitFor();
        assert.equal(
          await page
            .getByRole("button", { name: /^(Early check-out|Check out)$/ })
            .count(),
          0,
        );
      }
      assert.deepEqual(errors, []);
      results.push({
        scenario,
        result: "PASS",
        previewRequests: requests.filter(
          (item) => item.name === "bill_create_update",
        ).length,
        checkoutRequests: requests.filter(
          (item) => item.name === "booking_check_out",
        ).length,
      });
      await context.close();
    }
    fs.writeFileSync(
      output + "/results.json",
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
