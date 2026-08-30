import mongoose from "mongoose";
import { env } from "../config/env.js";
import { Transaction } from "../models/Transaction.js";
import { RecoveryDecision } from "../models/RecoveryDecision.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
import { AuditLog } from "../models/AuditLog.js";
const scenarios = [
  "retry_success",
  "insufficient_funds",
  "payment_method_failure",
  "gateway_timeout",
  "abandoned",
  "subscription_failure",
  "overdue",
  "repeated_failure",
  "already_recovered",
  "high_value",
];
function record(i) {
  const scenario = scenarios[i % scenarios.length];
  let amount = 999 + (i % 12) * 750,
    status = "FAILED",
    failureReason = "payment_method_failure",
    retryCount = 0,
    recoveryStatus = "PENDING",
    recoveredAmount = 0;
  if (scenario === "retry_success") {
    failureReason = "bank_timeout";
  }
  if (scenario === "gateway_timeout") {
    failureReason = "gateway_timeout";
  }
  if (scenario === "insufficient_funds") {
    failureReason = "insufficient_funds";
  }
  if (scenario === "abandoned") {
    status = "ABANDONED";
    failureReason = "checkout_abandoned";
  }
  if (scenario === "overdue") {
    status = "OVERDUE";
    failureReason = "invoice_overdue";
  }
  if (scenario === "subscription_failure") {
    failureReason = "subscription_charge_failed";
  }
  if (scenario === "repeated_failure") {
    failureReason = "bank_timeout";
    retryCount = 2;
  }
  if (scenario === "already_recovered") {
    status = "RECOVERED";
    recoveryStatus = "RECOVERED";
    recoveredAmount = amount;
  }
  if (scenario === "high_value") {
    amount = 18000 + i * 10;
    failureReason = "gateway_timeout";
  }
  return {
    transactionId: `TXN_${String(10001 + i).padStart(5, "0")}`,
    customerId: `CUS_${String(2001 + i).padStart(4, "0")}`,
    amount,
    currency: "INR",
    status,
    paymentMethod: ["UPI", "CARD", "NETBANKING"][i % 3],
    failureReason,
    retryCount,
    riskLevel: amount >= 10000 ? "HIGH" : "MEDIUM",
    recoveryStatus,
    recoveredAmount,
    createdAt: new Date(Date.now() - i * 3600000),
    lastAttemptAt: new Date(Date.now() - i * 3600000),
    customerHistory: {
      previousSuccessfulPayments: i % 5,
      previousMethods: ["UPI", "CARD"],
      optedOut: false,
    },
    subscriptionStatus:
      scenario === "subscription_failure" ? "PAST_DUE" : "NONE",
    scenario,
    recoveryWindowEndsAt: new Date(Date.now() + 86400000),
  };
}
export async function seed() {
  await Promise.all([
    Transaction.deleteMany({}),
    RecoveryDecision.deleteMany({}),
    RecoveryAction.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);
  const data = Array.from({ length: 110 }, (_, i) => record(i));
  data[2].transactionId = "TXN_DEMO_RETRY_SUCCESS";
  data[2].scenario = "retry_success";
  data[2].failureReason = "bank_timeout";
  data[7].transactionId = "TXN_DEMO_POLICY_BLOCK";
  data[7].scenario = "repeated_failure";
  data[7].retryCount = 2;
  data[9].transactionId = "TXN_DEMO_HIGH_VALUE";
  data[9].scenario = "high_value";
  data[11].transactionId = "TXN_DEMO_AI_FALLBACK";
  await Transaction.insertMany(data);
  return {
    seeded: data.length,
    demoTransactions: [
      "TXN_DEMO_RETRY_SUCCESS",
      "TXN_DEMO_POLICY_BLOCK",
      "TXN_DEMO_HIGH_VALUE",
      "TXN_DEMO_AI_FALLBACK",
    ],
  };
}
if (process.argv[1].endsWith("seed.js"))
  mongoose
    .connect(env.mongoUri)
    .then(async () => {
      console.log(await seed());
      await mongoose.disconnect();
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
