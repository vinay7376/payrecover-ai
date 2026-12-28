import { env } from "../config/env.js";

export function getActivePolicyConfig() {
  return {
    maxRetries: env.maxRetries,
    highValueThreshold: env.highValueThreshold,
    minConfidence: env.minConfidence,
    aiMode: env.openaiKey ? "OPENAI" : "FALLBACK",
    openaiModel: env.openaiKey ? env.openaiModel : null,
  };
}

export function evaluatePolicy(t, d, { duplicate = false } = {}) {
  const recommendedAction = d.recommendedAction || d.recommended_action;
  const isRecovered = t.status === "RECOVERED" || (t.recoveredAmount || 0) > 0;
  const isOptedOut = Boolean(t.customerHistory?.optedOut);
  const isExpired = Boolean(
    t.recoveryWindowEndsAt && new Date(t.recoveryWindowEndsAt) < new Date(),
  );
  const isDuplicate = Boolean(duplicate || t.actionInFlight);
  const isHighValue = t.amount >= env.highValueThreshold;
  const isLowConfidence = d.confidence < env.minConfidence;
  const exceedsRetries =
    recommendedAction === "RETRY_PAYMENT" && t.retryCount >= env.maxRetries;
  const notRetryEligible =
    recommendedAction === "RETRY_PAYMENT" &&
    !["FAILED", "PENDING"].includes(t.status);

  const checks = [
    {
      rule: "ALREADY_RECOVERED",
      label: "Unrecovered payment",
      passed: !isRecovered,
      detail: isRecovered
        ? "Payment is already recovered."
        : "Eligible for recovery check.",
    },
    {
      rule: "CUSTOMER_OPTED_OUT",
      label: "Customer consent",
      passed: !isOptedOut,
      detail: isOptedOut
        ? "Customer opted out of recovery outreach."
        : "Customer consent active.",
    },
    {
      rule: "RECOVERY_WINDOW_EXPIRED",
      label: "Recovery window",
      passed: !isExpired,
      detail: isExpired
        ? "Configured recovery window has expired."
        : "Within allowed recovery window.",
    },
    {
      rule: "DUPLICATE_ACTION_PREVENTED",
      label: "Idempotency & lock",
      passed: !isDuplicate,
      detail: isDuplicate
        ? "Duplicate action or concurrent execution detected."
        : "No duplicate attempt found.",
    },
    {
      rule: "HIGH_VALUE_REQUIRES_HUMAN",
      label: `Value limit (< ₹${env.highValueThreshold.toLocaleString("en-IN")})`,
      passed: !isHighValue,
      detail: isHighValue
        ? `Amount ₹${Number(t.amount).toLocaleString("en-IN")} requires human sign-off.`
        : "Below automated approval threshold.",
    },
    {
      rule: "LOW_CONFIDENCE_ESCALATION",
      label: `Confidence (>= ${Math.round(env.minConfidence * 100)}%)`,
      passed: !isLowConfidence,
      detail: isLowConfidence
        ? `Confidence ${Math.round(d.confidence * 100)}% below threshold.`
        : `Confidence ${Math.round(d.confidence * 100)}% meets threshold.`,
    },
    {
      rule: "MAX_RETRIES_REACHED",
      label: `Retry cap (${t.retryCount}/${env.maxRetries})`,
      passed: !exceedsRetries,
      detail: exceedsRetries
        ? `Retry count ${t.retryCount} hit max limit of ${env.maxRetries}.`
        : "Within retry budget.",
    },
    {
      rule: "PAYMENT_NOT_RETRY_ELIGIBLE",
      label: "Retry state eligibility",
      passed: !notRetryEligible,
      detail: notRetryEligible
        ? `Status ${t.status} is not eligible for direct auto-retry.`
        : "Status compatible with recommended action.",
    },
  ];

  if (isRecovered) return blocked("ALREADY_RECOVERED", "STOP", checks);
  if (isOptedOut) return blocked("CUSTOMER_OPTED_OUT", "STOP", checks);
  if (isExpired) return blocked("RECOVERY_WINDOW_EXPIRED", "STOP", checks);
  if (isDuplicate)
    return blocked("DUPLICATE_ACTION_PREVENTED", "ESCALATE_TO_HUMAN", checks);
  if (isHighValue)
    return blocked("HIGH_VALUE_REQUIRES_HUMAN", "ESCALATE_TO_HUMAN", checks);
  if (isLowConfidence)
    return blocked("LOW_CONFIDENCE_ESCALATION", "ESCALATE_TO_HUMAN", checks);
  if (exceedsRetries)
    return blocked("MAX_RETRIES_REACHED", "ESCALATE_TO_HUMAN", checks);
  if (notRetryEligible)
    return blocked("PAYMENT_NOT_RETRY_ELIGIBLE", "SEND_PAYMENT_LINK", checks);

  return {
    allowed: true,
    decision: "APPROVED",
    reason: "Action satisfies deterministic recovery policy.",
    finalAction: recommendedAction,
    checks,
  };
}

function blocked(reason, finalAction, checks) {
  return { allowed: false, decision: "BLOCKED", reason, finalAction, checks };
}
