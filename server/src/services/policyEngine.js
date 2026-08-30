import { env } from "../config/env.js";
export function evaluatePolicy(t, d, { duplicate = false } = {}) {
  const recommendedAction = d.recommendedAction || d.recommended_action;
  if (t.status === "RECOVERED" || t.recoveredAmount > 0)
    return blocked("ALREADY_RECOVERED", "STOP");
  if (t.customerHistory?.optedOut) return blocked("CUSTOMER_OPTED_OUT", "STOP");
  if (t.recoveryWindowEndsAt && new Date(t.recoveryWindowEndsAt) < new Date())
    return blocked("RECOVERY_WINDOW_EXPIRED", "STOP");
  if (duplicate || t.actionInFlight)
    return blocked("DUPLICATE_ACTION_PREVENTED", "ESCALATE_TO_HUMAN");
  if (t.amount >= env.highValueThreshold)
    return blocked("HIGH_VALUE_REQUIRES_HUMAN", "ESCALATE_TO_HUMAN");
  if (d.confidence < env.minConfidence)
    return blocked("LOW_CONFIDENCE_ESCALATION", "ESCALATE_TO_HUMAN");
  if (recommendedAction === "RETRY_PAYMENT" && t.retryCount >= env.maxRetries)
    return blocked("MAX_RETRIES_REACHED", "ESCALATE_TO_HUMAN");
  if (
    recommendedAction === "RETRY_PAYMENT" &&
    !["FAILED", "PENDING"].includes(t.status)
  )
    return blocked("PAYMENT_NOT_RETRY_ELIGIBLE", "SEND_PAYMENT_LINK");
  return {
    allowed: true,
    decision: "APPROVED",
    reason: "Action satisfies deterministic recovery policy.",
    finalAction: recommendedAction,
  };
}
function blocked(reason, finalAction) {
  return { allowed: false, decision: "BLOCKED", reason, finalAction };
}
