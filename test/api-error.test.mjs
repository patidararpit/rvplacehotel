import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { normalizeApiError, getApiFieldErrors } from "@/lib/api-error";
import { asArray, assertReadDataShape } from "@/lib/data";
import { getImageValidationError, getNonFiniteField } from "@/lib/validation";
import { ApiErrorAlert } from "@/components/ApiErrorAlert";
const failure = (status, data) => ({ response: { status, data } });
test("backend duplicate email message maps to its form field", () => {
  const error = failure(409, {
    success: false,
    message: "Email already exists",
  });
  assert.equal(normalizeApiError(error).message, "Email already exists");
  assert.deepEqual(getApiFieldErrors(error, ["name", "email"]), {
    email: "Email already exists",
  });
});
test("Fastify schema errors retain the actual field", () => {
  const error = failure(400, {
    code: "FST_ERR_VALIDATION",
    message: "body/email must match format email",
  });
  assert.equal(
    getApiFieldErrors(error, ["email"]).email,
    "email must match format email",
  );
});
test("array and map field errors map only to existing fields", () => {
  assert.deepEqual(
    getApiFieldErrors(
      failure(422, {
        errors: [
          { field: "mobile", message: "Invalid mobile" },
          { field: "internal", message: "Invalid" },
        ],
      }),
      ["mobile"],
    ),
    { mobile: "Invalid mobile" },
  );
  assert.deepEqual(
    getApiFieldErrors(
      failure(400, { fieldErrors: { name: "Name is required" } }),
      ["name"],
    ),
    { name: "Name is required" },
  );
});
test("network, timeout, cancellation and unknown values have stable fallbacks", () => {
  assert.equal(normalizeApiError({ code: "ERR_NETWORK" }).kind, "network");
  assert.match(
    normalizeApiError({ code: "ECONNABORTED" }).message,
    /timed out/,
  );
  assert.equal(normalizeApiError({ code: "ERR_CANCELED" }).kind, "cancelled");
  for (const input of [null, undefined, [], 42])
    assert.match(normalizeApiError(input).message, /Please try again/);
});
test("auth and permission failures remain distinct", () => {
  assert.equal(normalizeApiError(failure(401, {})).kind, "authentication");
  assert.equal(normalizeApiError(failure(403, {})).kind, "forbidden");
});
test("technical diagnostics never become user-visible messages", () => {
  for (const message of [
    "MongoServerError: E11000",
    "password=secret",
    "Bearer secret",
    "mongodb://private-server",
    "at fn (file.js:23)",
  ])
    assert.equal(
      normalizeApiError(failure(500, { message }), "Unable to save.").message,
      "Unable to save.",
    );
  assert.equal(
    normalizeApiError(failure(503, { message: "Maintenance in progress" }))
      .message,
    "Maintenance in progress",
  );
});
test("missing and malformed collections do not crash rendering", () => {
  for (const input of [null, undefined, {}, "wrong"])
    assert.deepEqual(asArray(input), []);
  assert.deepEqual(asArray([null, { name: "Guest" }, undefined]), [
    { name: "Guest" },
  ]);
});
test("upload validation follows backend image types and 3 MB limit", () => {
  assert.equal(
    getImageValidationError(new Blob(["image"], { type: "image/png" })),
    null,
  );
  assert.match(
    getImageValidationError(new Blob(["svg"], { type: "image/svg+xml" })),
    /JPEG/,
  );
  assert.match(
    getImageValidationError(
      new Blob([new Uint8Array(3 * 1024 * 1024 + 1)], { type: "image/png" }),
    ),
    /3 MB/,
  );
});
test("non-finite nested numeric inputs are rejected before JSON serialization", () => {
  assert.equal(
    getNonFiniteField({ extras: [{ amount: Infinity }] }),
    "extras.0.amount",
  );
  assert.equal(getNonFiniteField({ amount: 12.5, active: true }), null);
});
test("localized error alert exposes an accessible retry without raw data", () => {
  const markup = renderToStaticMarkup(
    createElement(ApiErrorAlert, {
      error: normalizeApiError(failure(400, { message: "Name is required" })),
      onRetry: () => {},
    }),
  );
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Name is required/);
  assert.match(markup, /Try again/);
  assert.equal(
    renderToStaticMarkup(
      createElement(ApiErrorAlert, {
        error: normalizeApiError({ code: "ERR_CANCELED" }),
      }),
    ),
    "",
  );
});

test("read DTO guards accept optional values and warn on malformed collections and numbers", () => {
  for (const value of [
    null,
    undefined,
    [],
    {},
    { rooms: [null, { roomNumber: "101", price: "100" }] },
  ])
    assert.doesNotThrow(() => assertReadDataShape(value));
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);
  try {
    for (const value of [
      { rooms: {} },
      { totalAmount: NaN },
      { name: { bad: true } },
    ])
      assert.doesNotThrow(() => assertReadDataShape(value));
    assert.equal(warnings.length, 3);
    assert.match(warnings[0][0], /Expected array/);
    assert.match(warnings[1][0], /Invalid numeric field/);
    assert.match(warnings[2][0], /Invalid text field/);
  } finally {
    console.warn = originalWarn;
  }
});
