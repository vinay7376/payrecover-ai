import { Transaction } from "../models/Transaction.js";
import { RecoveryDecision } from "../models/RecoveryDecision.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
export async function metrics() {
  const [tx, decisions, actions] = await Promise.all([
    Transaction.find(),
    RecoveryDecision.find(),
    RecoveryAction.find(),
  ]);
  const risk = tx
    .filter((t) => t.status !== "RECOVERED" || t.recoveredAmount > 0)
    .reduce((s, t) => s + t.amount, 0);
  const recovered = tx.reduce((s, t) => s + t.recoveredAmount, 0);
  const count = tx.filter((t) => t.recoveredAmount > 0).length;
  const recoveredActions = actions.filter((a) => a.amountRecovered > 0);
  const actionCounts = Object.fromEntries(
    [
      "RETRY_PAYMENT",
      "SEND_PAYMENT_LINK",
      "SEND_REMINDER",
      "ALTERNATE_PAYMENT_METHOD",
      "ESCALATE_TO_HUMAN",
      "STOP",
    ].map((a) => [a, actions.filter((x) => x.action === a).length]),
  );
  const blocked = actions.filter((a) => a.status === "BLOCKED").length;
  const byId = new Map(tx.map((t) => [t.transactionId, t]));
  const recoveryHours = recoveredActions.map(
    (a) => (a.executedAt - byId.get(a.transactionId).createdAt) / 3600000,
  );
  return {
    totalRevenueAtRisk: risk,
    totalRevenueRecovered: recovered,
    recoveryRate: tx.length ? count / tx.length : 0,
    recoveryAmountPercent: risk ? recovered / risk : 0,
    recoveredTransactions: count,
    transactions: tx.length,
    aiDecisions: decisions.length,
    successfulRecommendations: recoveredActions.length,
    failedRecommendations: actions.filter((a) =>
      ["RETRY_FAILED", "FAILED"].includes(a.result),
    ).length,
    escalations: actions.filter((a) => a.action === "ESCALATE_TO_HUMAN").length,
    stoppedActions: actions.filter((a) => a.action === "STOP").length,
    averageRecoveryTimeHours: recoveryHours.length
      ? recoveryHours.reduce((s, h) => s + h, 0) / recoveryHours.length
      : 0,
    averageAIConfidence: decisions.length
      ? decisions.reduce((s, d) => s + d.confidence, 0) / decisions.length
      : 0,
    blockedActions: blocked,
    retryLimitViolationsPrevented: decisions.filter(
      (d) => d.policyReason === "MAX_RETRIES_REACHED",
    ).length,
    duplicateActionsPrevented: decisions.filter(
      (d) => d.policyReason === "DUPLICATE_ACTION_PREVENTED",
    ).length,
    lowConfidenceEscalations: decisions.filter(
      (d) => d.policyReason === "LOW_CONFIDENCE_ESCALATION",
    ).length,
    actionCounts,
    funnel: {
      atRisk: tx.filter(
        (t) =>
          ["FAILED", "ABANDONED", "OVERDUE", "PENDING"].includes(t.status) ||
          t.recoveredAmount > 0,
      ).length,
      diagnosed: decisions.length,
      attempted: actions.length,
      recovered: count,
    },
  };
}
