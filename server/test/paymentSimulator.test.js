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

test("send payment link returns SENT without fake revenue recovery", () =>
  assert.deepEqual(
    simulate({ scenario: "abandoned", amount: 2100 }, "SEND_PAYMENT_LINK", 1),
    { result: "SENT", recovered: 0 },
  ));

test("escalate returns ESCALATED and stop returns STOPPED", () => {
  assert.equal(
    simulate({ amount: 25000 }, "ESCALATE_TO_HUMAN", 1).result,
    "ESCALATED",
  );
  assert.equal(simulate({ amount: 500 }, "STOP", 1).result, "STOPPED");
});
