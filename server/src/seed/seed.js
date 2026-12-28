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

const indianNames = [
  "Aarav Sharma",
  "Priya Nair",
  "Rohan Kulkarni",
  "Ananya Iyer",
  "Vikram Deshmukh",
  "Sneha Patel",
  "Kabir Verma",
  "Meera Krishnan",
  "Arjun Malhotra",
  "Divya Reddy",
  "Siddharth Joshi",
  "Neha Gupta",
  "Karan Mehta",
  "Ishita Banerjee",
  "Rahul Chatterjee",
  "Aditi Rao",
];

function record(i) {
  const scenario = scenarios[i % scenarios.length];
  const name = indianNames[i % indianNames.length];
  const email = `${name.toLowerCase().replace(/\s+/g, ".")}.${2001 + i}@example.in`;
  let amount = 999 + (i % 12) * 750;
  let status = "FAILED";
  let failureReason = "payment_method_failure";
  let retryCount = 0;
  let recoveryStatus = "PENDING";
  let recoveredAmount = 0;
  let optedOut = false;
  let recoveryWindowEndsAt = new Date(Date.now() + 86400000);

  if (scenario === "retry_success") {
    failureReason = "bank_timeout";
  } else if (scenario === "gateway_timeout") {
    failureReason = "gateway_timeout";
  } else if (scenario === "insufficient_funds") {
    failureReason = "insufficient_funds";
  } else if (scenario === "abandoned") {
    status = "ABANDONED";
    failureReason = "checkout_abandoned";
  } else if (scenario === "overdue") {
    status = "OVERDUE";
    failureReason = "invoice_overdue";
  } else if (scenario === "subscription_failure") {
    failureReason = "subscription_charge_failed";
  } else if (scenario === "repeated_failure") {
    failureReason = "bank_timeout";
    retryCount = 2;
  } else if (scenario === "already_recovered") {
    status = "RECOVERED";
    recoveryStatus = "RECOVERED";
    recoveredAmount = amount;
  } else if (scenario === "high_value") {
    amount = 18000 + i * 10;
    failureReason = "gateway_timeout";
  }

  return {
    transactionId: `TXN_${String(10001 + i).padStart(5, "0")}`,
    customerId: `CUS_${String(2001 + i).padStart(4, "0")}`,
    customerName: name,
    customerEmail: email,
    merchantOrderId: `ORD_${String(84001 + i)}`,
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
      optedOut,
    },
    subscriptionStatus:
      scenario === "subscription_failure" ? "PAST_DUE" : "NONE",
    scenario,
    recoveryWindowEndsAt,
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

  // Flagship deterministic demo scenarios for recruiters & evaluators
  data[2].transactionId = "TXN_DEMO_RETRY_SUCCESS";
  data[2].customerName = "Rohan Kulkarni";
  data[2].scenario = "retry_success";
  data[2].failureReason = "bank_timeout";
  data[2].amount = 4250;
  data[2].status = "FAILED";
  data[2].recoveryStatus = "PENDING";
  data[2].recoveredAmount = 0;

  data[7].transactionId = "TXN_DEMO_POLICY_BLOCK";
  data[7].customerName = "Meera Krishnan";
  data[7].scenario = "repeated_failure";
  data[7].failureReason = "bank_timeout";
  data[7].retryCount = 2;
  data[7].amount = 3499;
  data[7].status = "FAILED";
  data[7].recoveryStatus = "PENDING";
  data[7].recoveredAmount = 0;

  data[9].transactionId = "TXN_DEMO_HIGH_VALUE";
  data[9].customerName = "Vikram Deshmukh";
  data[9].scenario = "high_value";
  data[9].failureReason = "gateway_timeout";
  data[9].amount = 24500;
  data[9].riskLevel = "HIGH";
  data[9].status = "FAILED";
  data[9].recoveryStatus = "PENDING";
  data[9].recoveredAmount = 0;

  data[11].transactionId = "TXN_DEMO_AI_FALLBACK";
  data[11].customerName = "Sneha Patel";
  data[11].failureReason = "insufficient_funds";
  data[11].amount = 2890;
  data[11].status = "FAILED";
  data[11].recoveryStatus = "PENDING";
  data[11].recoveredAmount = 0;

  data[14].transactionId = "TXN_DEMO_OPTED_OUT";
  data[14].customerName = "Ananya Iyer";
  data[14].scenario = "opted_out";
  data[14].failureReason = "payment_method_failure";
  data[14].amount = 1750;
  data[14].status = "FAILED";
  data[14].recoveryStatus = "PENDING";
  data[14].recoveredAmount = 0;
  data[14].customerHistory.optedOut = true;

  data[18].transactionId = "TXN_DEMO_EXPIRED";
  data[18].customerName = "Karan Mehta";
  data[18].scenario = "window_expired";
  data[18].failureReason = "invoice_overdue";
  data[18].amount = 5600;
  data[18].status = "OVERDUE";
  data[18].recoveryStatus = "PENDING";
  data[18].recoveredAmount = 0;
  data[18].recoveryWindowEndsAt = new Date(Date.now() - 12 * 3600000);

  await Transaction.insertMany(data);
  return {
    seeded: data.length,
    demoTransactions: [
      "TXN_DEMO_RETRY_SUCCESS",
      "TXN_DEMO_POLICY_BLOCK",
      "TXN_DEMO_HIGH_VALUE",
      "TXN_DEMO_AI_FALLBACK",
      "TXN_DEMO_OPTED_OUT",
      "TXN_DEMO_EXPIRED",
    ],
  };
}

if (process.argv[1]?.endsWith("seed.js")) {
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
}
