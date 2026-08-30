import { Transaction } from "../models/Transaction.js";
import { RecoveryDecision } from "../models/RecoveryDecision.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
import { diagnose } from "./aiService.js";
import { evaluatePolicy } from "./policyEngine.js";
import { simulate } from "./paymentSimulator.js";
import { audit } from "./auditService.js";
export async function analyze(transactionId) {
  const t = await Transaction.findOne({ transactionId });
  if (!t) throw new Error("Transaction not found");
  const d = await diagnose(t.toObject());
  const decision = await RecoveryDecision.create({
    transactionId,
    diagnosis: d.diagnosis,
    recommendedAction: d.recommended_action,
    confidence: d.confidence,
    reason: d.reason,
    riskLevel: d.risk_level,
    source: d.source,
  });
  await audit(
    transactionId,
    "AI_DECISION_CREATED",
    d.source === "AI" ? "AI" : "SYSTEM",
    {
      recommendation: d.recommended_action,
      confidence: d.confidence,
      source: d.source,
    },
  );
  return { t, decision };
}
export async function process(transactionId) {
  const t = await Transaction.findOne({ transactionId });
  if (!t) throw new Error("Transaction not found");
  const { decision } = await analyze(transactionId);
  const attempt =
    decision.recommendedAction === "RETRY_PAYMENT" ? t.retryCount + 1 : 1;
  const key = `${transactionId}:${decision.recommendedAction}:${attempt}`;
  const existing = await RecoveryAction.findOne({ idempotencyKey: key });
  const policy = evaluatePolicy(t, decision, { duplicate: Boolean(existing) });
  await RecoveryDecision.findByIdAndUpdate(decision._id, {
    policyDecision: policy.decision,
    policyReason: policy.reason,
  });
  await audit(transactionId, "POLICY_CHECK", "POLICY_ENGINE", policy);
  let action = policy.finalAction;
  let result,
    recovered = 0;
  if (existing) {
    result = "DUPLICATE_PREVENTED";
    action = policy.finalAction;
  } else {
    const out = simulate(t.toObject(), action, attempt);
    result = out.result;
    recovered = out.recovered;
    await RecoveryAction.create({
      transactionId,
      action,
      status: policy.allowed ? "EXECUTED" : "BLOCKED",
      attemptNumber: attempt,
      result,
      amountRecovered: recovered,
      idempotencyKey: key,
    });
  }
  const update = { lastAttemptAt: new Date(), actionInFlight: false };
  if (action === "RETRY_PAYMENT") update.retryCount = t.retryCount + 1;
  if (recovered) {
    update.status = "RECOVERED";
    update.recoveryStatus = "RECOVERED";
    update.recoveredAmount = recovered;
  } else if (t.status === "RECOVERED" || t.recoveredAmount > 0)
    update.recoveryStatus = "RECOVERED";
  else if (action === "ESCALATE_TO_HUMAN") update.recoveryStatus = "ESCALATED";
  else if (action === "STOP") update.recoveryStatus = "STOPPED";
  else update.recoveryStatus = "ATTEMPTED";
  await Transaction.updateOne({ _id: t._id }, update);
  await audit(
    transactionId,
    "RECOVERY_ACTION",
    policy.allowed ? "SYSTEM" : "POLICY_ENGINE",
    { action, result, recovered, attempt, policyReason: policy.reason },
  );
  return {
    transactionId,
    decision: {
      ...decision.toObject(),
      policyDecision: policy.decision,
      policyReason: policy.reason,
    },
    policy,
    action,
    result,
    recovered,
  };
}
export async function processBatch() {
  const eligible = await Transaction.find({
    status: { $in: ["FAILED", "ABANDONED", "OVERDUE", "PENDING"] },
    recoveryStatus: { $nin: ["RECOVERED", "ESCALATED", "STOPPED"] },
  }).sort({ createdAt: 1 });
  const outcomes = [];
  for (const t of eligible) {
    try {
      outcomes.push(await process(t.transactionId));
    } catch (e) {
      await audit(t.transactionId, "PROCESSING_ERROR", "SYSTEM", {
        message: e.message,
      });
      outcomes.push({ transactionId: t.transactionId, error: e.message });
    }
  }
  return { processed: outcomes.length, outcomes };
}
