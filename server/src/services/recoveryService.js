import { Transaction } from "../models/Transaction.js";
import { RecoveryDecision } from "../models/RecoveryDecision.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
import { diagnose } from "./aiService.js";
import { evaluatePolicy } from "./policyEngine.js";
import { simulate } from "./paymentSimulator.js";
import { audit } from "./auditService.js";

function httpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export async function analyze(transactionId) {
  const t = await Transaction.findOne({ transactionId });
  if (!t) throw httpError("Transaction not found", 404);
  const d = await diagnose(t.toObject());
  if (d.citations?.length) {
    await audit(transactionId, "RAG_CONTEXT_RETRIEVED", "SYSTEM", {
      mode: d.ragMode,
      playbooks: d.citations.map((c) => c.id),
      similarRecovered: `${d.similarCases?.recoveredCount || 0}/${d.similarCases?.similarCount || 0}`,
    });
  }
  const decision = await RecoveryDecision.create({
    transactionId,
    diagnosis: d.diagnosis,
    recommendedAction: d.recommended_action,
    confidence: d.confidence,
    reason: d.reason,
    riskLevel: d.risk_level,
    recommendedChannel: d.recommendedChannel,
    optimalRetryWindow: d.optimalRetryWindow,
    estimatedRecoveryProbability: d.estimatedRecoveryProbability,
    source: d.source,
    ragMode: d.ragMode,
    citations: d.citations || [],
    similarCases: d.similarCases,
  });

  await Transaction.updateOne(
    { _id: t._id },
    {
      recommendedChannel: d.recommendedChannel,
      optimalRetryWindow: d.optimalRetryWindow,
      estimatedRecoveryProbability: d.estimatedRecoveryProbability,
    },
  );

  await audit(
    transactionId,
    "AI_DECISION_CREATED",
    d.source === "AI" ? "AI" : "SYSTEM",
    {
      recommendation: d.recommended_action,
      confidence: d.confidence,
      source: d.source,
      channel: d.recommendedChannel,
      retryWindow: d.optimalRetryWindow,
    },
  );
  return { t, decision };
}

export async function process(transactionId) {
  const locked = await Transaction.findOneAndUpdate(
    { transactionId, actionInFlight: { $ne: true } },
    { $set: { actionInFlight: true } },
    { new: true },
  );
  if (!locked) {
    const exists = await Transaction.exists({ transactionId });
    if (!exists) throw httpError("Transaction not found", 404);
    throw httpError("Transaction is currently being processed", 409);
  }

  try {
    const t = locked;
    const { decision } = await analyze(transactionId);
    const attempt =
      decision.recommendedAction === "RETRY_PAYMENT" ? t.retryCount + 1 : 1;
    const key = `${transactionId}:${decision.recommendedAction}:${attempt}`;
    const existing = await RecoveryAction.findOne({ idempotencyKey: key });
    const policy = evaluatePolicy(
      { ...t.toObject(), actionInFlight: false },
      decision,
      { duplicate: Boolean(existing) },
    );

    await RecoveryDecision.findByIdAndUpdate(decision._id, {
      finalAction: policy.finalAction,
      policyDecision: policy.decision,
      policyReason: policy.reason,
      policyChecks: policy.checks,
    });
    await audit(transactionId, "POLICY_CHECK", "POLICY_ENGINE", {
      decision: policy.decision,
      reason: policy.reason,
      requestedAction: decision.recommendedAction,
      finalAction: policy.finalAction,
    });

    const action = policy.finalAction;
    let result;
    let recovered = 0;

    if (existing) {
      result = "DUPLICATE_PREVENTED";
    } else {
      const out = simulate(t.toObject(), action, attempt);
      result = out.result;
      recovered = out.recovered;
      await RecoveryAction.create({
        transactionId,
        requestedAction: decision.recommendedAction,
        action,
        status: policy.allowed ? "EXECUTED" : "BLOCKED",
        attemptNumber: attempt,
        result,
        amountRecovered: recovered,
        executedBy: "SYSTEM",
        idempotencyKey: key,
      });
    }

    const update = { lastAttemptAt: new Date() };
    if (action === "RETRY_PAYMENT") update.retryCount = t.retryCount + 1;
    if (recovered > 0) {
      update.status = "RECOVERED";
      update.recoveryStatus = "RECOVERED";
      update.recoveredAmount = recovered;
    } else if (t.status === "RECOVERED" || (t.recoveredAmount || 0) > 0) {
      update.recoveryStatus = "RECOVERED";
    } else if (action === "ESCALATE_TO_HUMAN") {
      update.recoveryStatus = "ESCALATED";
    } else if (action === "STOP") {
      update.recoveryStatus = "STOPPED";
    } else {
      update.recoveryStatus = "ATTEMPTED";
    }

    await Transaction.updateOne({ _id: t._id }, { $set: update });
    await audit(
      transactionId,
      "RECOVERY_ACTION",
      policy.allowed ? "SYSTEM" : "POLICY_ENGINE",
      {
        requestedAction: decision.recommendedAction,
        action,
        result,
        recovered,
        attempt,
        policyReason: policy.reason,
      },
    );

    return {
      transactionId,
      decision: {
        ...decision.toObject(),
        finalAction: policy.finalAction,
        policyDecision: policy.decision,
        policyReason: policy.reason,
        policyChecks: policy.checks,
      },
      policy,
      action,
      result,
      recovered,
    };
  } finally {
    await Transaction.updateOne(
      { transactionId },
      { $set: { actionInFlight: false } },
    );
  }
}

export async function reviewEscalation(
  transactionId,
  { resolution, note = "", reviewer = "Ops Reviewer" },
) {
  const t = await Transaction.findOne({ transactionId });
  if (!t) throw httpError("Transaction not found", 404);
  if (t.status === "RECOVERED" || (t.recoveredAmount || 0) > 0) {
    throw httpError("Transaction is already recovered", 409);
  }

  const actionMap = {
    APPROVE_RETRY: "RETRY_PAYMENT",
    SEND_PAYMENT_LINK: "SEND_PAYMENT_LINK",
    STOP: "STOP",
  };
  const action = actionMap[resolution];
  if (!action) throw httpError("Unsupported review resolution", 400);

  const attempt = (await RecoveryAction.countDocuments({ transactionId })) + 1;
  const out = simulate(t.toObject(), action, attempt);
  const key = `${transactionId}:HUMAN:${action}:${attempt}`;

  await RecoveryAction.create({
    transactionId,
    requestedAction: "HUMAN_REVIEW",
    action,
    status: "EXECUTED",
    attemptNumber: attempt,
    result: out.result,
    amountRecovered: out.recovered,
    executedBy: "USER",
    note,
    idempotencyKey: key,
  });

  const update = {
    lastAttemptAt: new Date(),
    humanReviewNote: note,
    reviewedBy: reviewer,
    reviewedAt: new Date(),
  };
  if (action === "RETRY_PAYMENT") update.retryCount = t.retryCount + 1;
  if (out.recovered > 0) {
    update.status = "RECOVERED";
    update.recoveryStatus = "RECOVERED";
    update.recoveredAmount = out.recovered;
  } else if (action === "STOP") {
    update.recoveryStatus = "STOPPED";
  } else {
    update.recoveryStatus = "ATTEMPTED";
  }

  await Transaction.updateOne({ _id: t._id }, { $set: update });
  await audit(transactionId, "HUMAN_REVIEW_RESOLVED", "USER", {
    resolution,
    action,
    result: out.result,
    recovered: out.recovered,
    reviewer,
    note,
  });

  return {
    transactionId,
    resolution,
    action,
    result: out.result,
    recovered: out.recovered,
    reviewedBy: reviewer,
    note,
  };
}

export async function processBatch() {
  const eligible = await Transaction.find({
    status: { $in: ["FAILED", "ABANDONED", "OVERDUE", "PENDING"] },
    recoveryStatus: { $nin: ["RECOVERED", "ESCALATED", "STOPPED"] },
  }).sort({ createdAt: 1 });

  const outcomes = [];
  let recoveredCount = 0;
  let recoveredAmount = 0;
  let escalatedCount = 0;
  let stoppedCount = 0;

  for (const t of eligible) {
    try {
      const outcome = await process(t.transactionId);
      outcomes.push(outcome);
      if (outcome.recovered > 0) {
        recoveredCount += 1;
        recoveredAmount += outcome.recovered;
      } else if (outcome.action === "ESCALATE_TO_HUMAN") {
        escalatedCount += 1;
      } else if (outcome.action === "STOP") {
        stoppedCount += 1;
      }
    } catch (e) {
      await audit(t.transactionId, "PROCESSING_ERROR", "SYSTEM", {
        message: e.message,
      });
      outcomes.push({ transactionId: t.transactionId, error: e.message });
    }
  }

  return {
    processed: outcomes.length,
    recoveredCount,
    recoveredAmount,
    escalatedCount,
    stoppedCount,
    outcomes,
  };
}
