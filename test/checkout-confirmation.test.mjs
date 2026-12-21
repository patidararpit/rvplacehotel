import { calculateDailyBillingDays as computeDailyBillingDays } from "../../rb_backend/src/utils/billingCycle.js";
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  checkoutInputs,
  checkoutInputToIso,
  validCheckoutIso,
} from "../src/lib/checkout-time.ts";
import { SelectAllPermissions } from "../src/components/SelectAllPermissions.tsx";
test("IST form defaults and selected instants are independent of browser timezone", () => {
  assert.deepEqual(checkoutInputs(new Date("2026-10-07T06:30:42Z")), {
    date: "2026-10-07",
    time: "12:00:42",
  });
  assert.equal(
    checkoutInputToIso("2026-10-07", "12:00"),
    "2026-10-07T06:30:00.000Z",
  );
  assert.equal(
    checkoutInputToIso("2026-10-07", "09:00"),
    "2026-10-07T03:30:00.000Z",
  );
  assert.equal(
    checkoutInputs(new Date("2026-10-06T20:00:00Z")).date,
    "2026-10-07",
  );
  for (const [date, time] of [
    ["2026-02-30", "09:00"],
    ["bad", "09:00"],
    ["2026-10-07", "25:00"],
    ["2026-10-07", "12:60"],
  ])
    assert.equal(checkoutInputToIso(date, time), null);
  for (const value of [
    "2026-10-07T12:00",
    "2026-02-30T09:00:00Z",
    "2026-10-07T24:00:00Z",
  ])
    assert.equal(validCheckoutIso(value), false);
  assert.equal(validCheckoutIso("2026-10-07T12:00:00+05:30"), true);
});
test("selected manual IST time preserves the existing cutoff rules", () => {
  for (const [date, time, days] of [
    ["2026-10-06", "16:00", 1],
    ["2026-10-07", "09:00", 1],
    ["2026-10-07", "10:00", 2],
    ["2026-10-07", "12:00", 2],
    ["2026-10-08", "12:00", 3],
  ]) {
    assert.equal(
      computeDailyBillingDays(
        "2026-10-06T14:00:00+05:30",
        checkoutInputToIso(date, time),
      ),
      days,
    );
  }
});
test("Select All reflects none, partial, full and disabled permission states", () => {
  const render = (selected, disabled = false) =>
    renderToStaticMarkup(
      React.createElement(SelectAllPermissions, {
        available: ["view", "edit"],
        selected,
        disabled,
        onChange() {},
      }),
    );
  assert.match(render([]), /aria-checked="false"/);
  assert.match(render(["view"]), /aria-checked="mixed"/);
  assert.match(render(["view", "edit"]), /aria-checked="true"/);
  assert.match(render(["view", "edit"], true), /disabled/);
});

test("Select All only adds assignable values and preserves hidden existing grants", () => {
  let selected = ["hidden-existing"];
  const render = () =>
    SelectAllPermissions({
      available: ["view", "edit", "view"],
      selected,
      onChange(values) {
        selected = values;
      },
    }).props.children[0];
  render().props.onChange({ target: { checked: true } });
  assert.deepEqual(selected, ["hidden-existing", "view", "edit"]);
  render().props.onChange({ target: { checked: false } });
  assert.deepEqual(selected, ["hidden-existing"]);
});
