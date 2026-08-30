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
test("permits eligible retry", () =>
  assert.equal(evaluatePolicy(t, d).allowed, true));
test("blocks max retry", () =>
  assert.equal(
    evaluatePolicy({ ...t, retryCount: 2 }, d).reason,
    "MAX_RETRIES_REACHED",
  ));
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
