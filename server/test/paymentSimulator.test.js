import test from "node:test";
import assert from "node:assert/strict";
import { simulate } from "../src/services/paymentSimulator.js";
test("retry success recovers full amount", () =>
  assert.deepEqual(
    simulate({ scenario: "retry_success", amount: 4999 }, "RETRY_PAYMENT", 1),
    { result: "SUCCESS", recovered: 4999 },
  ));
test("repeat failure fails", () =>
  assert.equal(
    simulate({ scenario: "repeated_failure", amount: 5 }, "RETRY_PAYMENT", 1)
      .result,
    "RETRY_FAILED",
  ));
