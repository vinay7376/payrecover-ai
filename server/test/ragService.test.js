import test from "node:test";
import assert from "node:assert/strict";
import {
  tokenize,
  cosineSimilarityMap,
  retrievePlaybooksLexical,
  listPlaybooks,
} from "../src/services/ragService.js";

test("knowledge base contains curated fintech recovery playbooks", () => {
  const docs = listPlaybooks();
  assert.ok(docs.length >= 10);
  assert.ok(docs.some((d) => d.id === "PB_UPI_TIMEOUT"));
  assert.ok(docs.some((d) => d.id === "PB_CONSENT_OPT_OUT"));
});

test("tokenize strips stopwords and normalizes case", () => {
  const tokens = tokenize("The Bank Timeout for UPI payment!");
  assert.ok(tokens.includes("bank"));
  assert.ok(tokens.includes("timeout"));
  assert.ok(!tokens.includes("the"));
});

test("cosineSimilarityMap returns 1 for identical vectors and 0 for disjoint", () => {
  const a = new Map([["upi", 2], ["timeout", 1]]);
  const b = new Map([["card", 3]]);
  assert.ok(Math.abs(cosineSimilarityMap(a, a) - 1) < 1e-9);
  assert.equal(cosineSimilarityMap(a, b), 0);
});

test("retrieves UPI timeout playbook for bank timeout failure", () => {
  const docs = retrievePlaybooksLexical("bank_timeout UPI FAILED", {
    failureReason: "bank_timeout",
    paymentMethod: "UPI",
    amount: 2500,
    retryCount: 0,
  });
  assert.equal(docs[0].id, "PB_UPI_TIMEOUT");
  assert.ok(docs[0].score > 0.3);
});

test("retrieves consent opt-out playbook when customer opted out", () => {
  const docs = retrievePlaybooksLexical("opted_out consent stop", {
    failureReason: "bank_timeout",
    paymentMethod: "UPI",
    amount: 2500,
    retryCount: 0,
    customerHistory: { optedOut: true },
  });
  assert.equal(docs[0].id, "PB_CONSENT_OPT_OUT");
});

test("retrieves high-value governance playbook for large amounts", () => {
  const docs = retrievePlaybooksLexical("high_value gateway_timeout", {
    failureReason: "gateway_timeout",
    paymentMethod: "CARD",
    amount: 25000,
    retryCount: 0,
  });
  assert.equal(docs[0].id, "PB_HIGH_VALUE_RISK");
});
