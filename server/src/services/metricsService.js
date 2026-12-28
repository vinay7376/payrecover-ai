import { Transaction } from "../models/Transaction.js";
import { RecoveryDecision } from "../models/RecoveryDecision.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
import { getActivePolicyConfig } from "./policyEngine.js";

const ALL_ACTIONS = [
  "RETRY_PAYMENT",
  "SEND_PAYMENT_LINK",
  "SEND_REMINDER",
  "ALTERNATE_PAYMENT_METHOD",
  "ESCALATE_TO_HUMAN",
  "STOP",
];

export async function metrics() {
  const [tx, decisions, actions] = await Promise.all([
    Transaction.find().lean(),
    RecoveryDecision.find().lean(),
    RecoveryAction.find().lean(),
  ]);

  const riskPopulation = tx.filter(
    (t) => t.status !== "RECOVERED" || (t.recoveredAmount || 0) > 0,
  );
  const risk = riskPopulation.reduce((s, t) => s + (t.amount || 0), 0);
  const recovered = tx.reduce((s, t) => s + (t.recoveredAmount || 0), 0);
  const remainingAtRisk = Math.max(0, risk - recovered);
  const recoveredCount = tx.filter((t) => (t.recoveredAmount || 0) > 0).length;
  const recoveredActions = actions.filter((a) => (a.amountRecovered || 0) > 0);
  const pendingReviewCount = tx.filter(
    (t) => t.recoveryStatus === "ESCALATED" && t.status !== "RECOVERED",
  ).length;
  const eligibleCount = tx.filter(
    (t) =>
      ["FAILED", "ABANDONED", "OVERDUE", "PENDING"].includes(t.status) &&
      !["RECOVERED", "ESCALATED", "STOPPED"].includes(t.recoveryStatus),
  ).length;

  const actionCounts = Object.fromEntries(
    ALL_ACTIONS.map((a) => [a, actions.filter((x) => x.action === a).length]),
  );

  const byId = new Map(tx.map((t) => [t.transactionId, t]));
  const recoveryHours = recoveredActions
    .map((a) => {
      const txn = byId.get(a.transactionId);
      if (!txn?.createdAt || !a.executedAt) return null;
      return Math.max(
        0,
        (new Date(a.executedAt) - new Date(txn.createdAt)) / 3600000,
      );
    })
    .filter((v) => v !== null);

  // Breakdown by failure reason
  const reasonMap = new Map();
  for (const t of tx) {
    const key = t.failureReason || "unknown";
    const entry = reasonMap.get(key) || {
      reason: key,
      total: 0,
      recovered: 0,
      amountAtRisk: 0,
      amountRecovered: 0,
    };
    entry.total += 1;
    entry.amountAtRisk += t.amount || 0;
    if ((t.recoveredAmount || 0) > 0) {
      entry.recovered += 1;
      entry.amountRecovered += t.recoveredAmount || 0;
    }
    reasonMap.set(key, entry);
  }
  const byFailureReason = Array.from(reasonMap.values())
    .sort((a, b) => b.amountAtRisk - a.amountAtRisk)
    .map((e) => ({
      ...e,
      recoveryRate: e.total ? e.recovered / e.total : 0,
    }));

  // Breakdown by payment method
  const methodMap = new Map();
  for (const t of tx) {
    const key = t.paymentMethod || "OTHER";
    const entry = methodMap.get(key) || {
      method: key,
      total: 0,
      recovered: 0,
      amountAtRisk: 0,
      amountRecovered: 0,
    };
    entry.total += 1;
    entry.amountAtRisk += t.amount || 0;
    if ((t.recoveredAmount || 0) > 0) {
      entry.recovered += 1;
      entry.amountRecovered += t.recoveredAmount || 0;
    }
    methodMap.set(key, entry);
  }
  const byPaymentMethod = Array.from(methodMap.values()).sort(
    (a, b) => b.amountAtRisk - a.amountAtRisk,
  );

  // Policy block breakdown
  const blockCounts = {};
  for (const d of decisions) {
    if (d.policyDecision === "BLOCKED" && d.policyReason) {
      blockCounts[d.policyReason] = (blockCounts[d.policyReason] || 0) + 1;
    }
  }

  // Unique transaction counts for a truthful funnel
  const diagnosedIds = new Set(decisions.map((d) => d.transactionId));
  const attemptedIds = new Set(actions.map((a) => a.transactionId));

  // Source counts
  const aiSourceCount = decisions.filter((d) => d.source === "AI").length;
  const fallbackSourceCount = decisions.filter(
    (d) => d.source === "FALLBACK",
  ).length;

  return {
    totalRevenueAtRisk: risk,
    totalRevenueRecovered: recovered,
    remainingRevenueAtRisk: remainingAtRisk,
    recoveryRate: tx.length ? recoveredCount / tx.length : 0,
    recoveryAmountPercent: risk ? recovered / risk : 0,
    recoveredTransactions: recoveredCount,
    transactions: tx.length,
    eligibleCount,
    pendingReviewCount,
    aiDecisions: decisions.length,
    aiSourceCount,
    fallbackSourceCount,
    successfulRecommendations: recoveredActions.length,
    failedRecommendations: actions.filter((a) =>
      ["RETRY_FAILED", "FAILED"].includes(a.result),
    ).length,
    escalations: actions.filter((a) => a.action === "ESCALATE_TO_HUMAN").length,
    stoppedActions: actions.filter((a) => a.action === "STOP").length,
    humanResolvedCount: actions.filter((a) => a.executedBy === "USER").length,
    averageRecoveryTimeHours: recoveryHours.length
      ? recoveryHours.reduce((s, h) => s + h, 0) / recoveryHours.length
      : 0,
    averageAIConfidence: decisions.length
      ? decisions.reduce((s, d) => s + (d.confidence || 0), 0) / decisions.length
      : 0,
    blockedActions: actions.filter((a) => a.status === "BLOCKED").length,
    retryLimitViolationsPrevented: blockCounts.MAX_RETRIES_REACHED || 0,
    duplicateActionsPrevented: blockCounts.DUPLICATE_ACTION_PREVENTED || 0,
    lowConfidenceEscalations: blockCounts.LOW_CONFIDENCE_ESCALATION || 0,
    highValueEscalations: blockCounts.HIGH_VALUE_REQUIRES_HUMAN || 0,
    optedOutStopped: blockCounts.CUSTOMER_OPTED_OUT || 0,
    expiredStopped: blockCounts.RECOVERY_WINDOW_EXPIRED || 0,
    blockCounts,
    actionCounts,
    byFailureReason,
    byPaymentMethod,
    policyConfig: getActivePolicyConfig(),
    funnel: {
      atRisk: riskPopulation.length,
      diagnosed: diagnosedIds.size,
      attempted: attemptedIds.size,
      recovered: recoveredCount,
    },
  };
}
