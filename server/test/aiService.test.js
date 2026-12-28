import test from "node:test";
import assert from "node:assert/strict";
import {
  decisionSchema,
  fallbackDecision,
  buildRecoveryStrategy,
} from "../src/services/aiService.js";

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

test("fallback has valid schema and recommends retry for bank timeout", () => {
  const decision = fallbackDecision({
    amount: 500,
    status: "FAILED",
    failureReason: "bank_timeout",
    customerHistory: {},
  });
  assert.equal(decisionSchema.parse(decision).recommended_action, "RETRY_PAYMENT");
  assert.equal(decision.source, "FALLBACK");
  assert.equal(decision.recommendedChannel, "AUTO_RETRY");
});

test("fallback stops immediately for opted-out customers", () => {
  const decision = fallbackDecision({
    amount: 1500,
    status: "FAILED",
    failureReason: "bank_timeout",
    customerHistory: { optedOut: true },
  });
  assert.equal(decision.recommended_action, "STOP");
  assert.equal(decision.estimatedRecoveryProbability, 0);
});

test("buildRecoveryStrategy suggests alternate rail for insufficient funds", () => {
  const strategy = buildRecoveryStrategy(
    { amount: 2500, status: "FAILED", paymentMethod: "UPI", failureReason: "insufficient_funds" },
    "ALTERNATE_PAYMENT_METHOD",
  );
  assert.match(strategy.recommendedChannel, /CARD/);
  assert.ok(strategy.estimatedRecoveryProbability > 0);
});
