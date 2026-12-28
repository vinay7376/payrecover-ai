import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePolicy } from "../src/services/policyEngine.js";

const t = {
  status: "FAILED",
  amount: 1000,
  retryCount: 0,
  customerHistory: {},
};
const d = { recommendedAction: "RETRY_PAYMENT", confidence: 0.9 };

test("permits eligible retry and returns full checks list", () => {
  const res = evaluatePolicy(t, d);
  assert.equal(res.allowed, true);
  assert.equal(res.checks.length, 8);
  assert.ok(res.checks.every((c) => c.passed));
});

test("blocks max retry", () => {
  const res = evaluatePolicy({ ...t, retryCount: 2 }, d);
  assert.equal(res.reason, "MAX_RETRIES_REACHED");
  assert.equal(res.finalAction, "ESCALATE_TO_HUMAN");
});

test("blocks high amount", () =>
  assert.equal(
    evaluatePolicy({ ...t, amount: 15000 }, d).finalAction,
    "ESCALATE_TO_HUMAN",
  ));

test("blocks low confidence", () =>
  assert.equal(
    evaluatePolicy(t, { ...d, confidence: 0.2 }).reason,
    "LOW_CONFIDENCE_ESCALATION",
  ));

test("blocks duplicates", () =>
  assert.equal(
    evaluatePolicy(t, d, { duplicate: true }).reason,
    "DUPLICATE_ACTION_PREVENTED",
  ));

test("stops opted out customer", () =>
  assert.equal(
    evaluatePolicy({ ...t, customerHistory: { optedOut: true } }, d)
      .finalAction,
    "STOP",
  ));

test("stops already recovered transaction", () =>
  assert.equal(
    evaluatePolicy({ ...t, status: "RECOVERED", recoveredAmount: 1000 }, d)
      .reason,
    "ALREADY_RECOVERED",
  ));

test("stops expired recovery window", () =>
  assert.equal(
    evaluatePolicy(
      { ...t, recoveryWindowEndsAt: new Date(Date.now() - 3600000) },
      d,
    ).reason,
    "RECOVERY_WINDOW_EXPIRED",
  ));

test("redirects non-retry-eligible abandoned checkout to payment link", () => {
  const res = evaluatePolicy({ ...t, status: "ABANDONED" }, d);
  assert.equal(res.allowed, false);
  assert.equal(res.reason, "PAYMENT_NOT_RETRY_ELIGIBLE");
  assert.equal(res.finalAction, "SEND_PAYMENT_LINK");
});
