import test from "node:test";
import assert from "node:assert/strict";
import { decisionSchema, fallbackDecision } from "../src/services/aiService.js";
const good = {
  diagnosis: "valid_diagnosis",
  revenue_at_risk: 100,
  recommended_action: "RETRY_PAYMENT",
  reason: "valid reason",
  confidence: 0.8,
  risk_level: "LOW",
  max_retries: 2,
};
test("accepts valid structured decision", () =>
  assert.equal(decisionSchema.parse(good).confidence, 0.8));
test("rejects unsupported action", () =>
  assert.throws(() =>
    decisionSchema.parse({ ...good, recommended_action: "CHARGE_CARD" }),
  ));
test("rejects missing confidence", () =>
  assert.throws(() => decisionSchema.parse(({ confidence, ...x }) => x)(good)));
test("fallback has valid response", () =>
  assert.equal(
    decisionSchema.parse(
      fallbackDecision({
        amount: 500,
        status: "FAILED",
        failureReason: "bank_timeout",
        customerHistory: {},
      }),
    ).recommended_action,
    "RETRY_PAYMENT",
  ));
