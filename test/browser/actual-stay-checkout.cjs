const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const origin = process.env.DASHBOARD_URL || "http://127.0.0.1:3001";
const output = process.env.STAY_TEST_OUTPUT || "/tmp/rb-stay-browser";
fs.mkdirSync(output, { recursive: true });
const id = "0123456789abcdef01234567",
  branchId = "abcdef0123456789abcdef01";
const scheduledIn = "2026-10-06T11:30:00.000Z",
  scheduledOut = "2026-10-09T04:30:00.000Z",
  earlyOut = "2026-10-06T13:30:00.000Z";
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  });
  const results = [];
  try {
    for (const scenario of [
      "early-daily",
      "normal-daily",
      "early-hourly",
      "booked",
      "early-daily-retry",
    ]) {
      const hourly = scenario === "early-hourly",
        normal = scenario === "normal-daily",
        booked = scenario === "booked";
      const retry = scenario === "early-daily-retry";
      const now = normal ? scheduledOut : earlyOut;
      const nights = hourly ? 0 : normal ? 3 : 1;
      const amount = hourly ? 600 : nights * 1200;
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        timezoneId: "Asia/Kolkata",
      });
      await context.addInitScript(
        ({ id, branchId }) => {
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
              checkOutTime: "10:00 AM",
            }),
          };
          for (const [key, value] of Object.entries(entries))
            localStorage.setItem(key, value);
        },
        { id, branchId },
      );
      const booking = {
        _id: id,
        booking_id: id,
        bookingNumber: "STAY-TEST",
        bookingStatus: booked ? "BOOKED" : "CHECKED_IN",
        bookingType: hourly ? "HOURLY" : "DAILY",
        checkInDate: scheduledIn,
        checkOutDate: scheduledOut,
        actualCheckIn: booked ? null : scheduledIn,
        actualCheckOut: null,
        billingCutoffTime: "10:00 AM",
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
        billingHours: hourly ? 2 : 0,
        roomRatePerDay: hourly ? 0 : 1200,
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
        billingCutoffTime: "10:00 AM",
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
        if (name === "booking_check_out")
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
              billingHours: hourly ? 2 : 0,
              ratePerNight: 1200,
              hourlyRate: 300,
              actualCheckIn: scheduledIn,
              actualCheckOut: now,
            },
          };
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
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date(now));
      await page.goto(origin + "/app/bookings/checkout?bookingId=" + id);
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
        const text = await page.locator("body").innerText();
        assert.ok(
          text.includes(hourly ? "2 hours" : normal ? "3 days" : "1 day"),
          text.slice(-2000),
        );
        assert.ok(
          text.includes("₹" + amount),
          "preview must use server rate and amount",
        );
        if (!normal && !retry)
          assert.ok(text.includes("Refund Due / Excess Advance"));
        await checkout.click();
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
        const roomTable = invoice.locator("table").filter({
          has: page.getByRole("columnheader", { name: "ROOM NO." }),
        });
        const cells = await roomTable
          .locator("tbody tr")
          .first()
          .locator("td")
          .allTextContents();
        assert.equal(cells[4], hourly ? "2" : String(nights));
        assert.match(cells[5], hourly ? /300/ : /1,200|1200/);
        assert.match(
          cells[6],
          new RegExp(
            String(amount).replace("3600", "3,?600").replace("1200", "1,?200"),
          ),
        );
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
