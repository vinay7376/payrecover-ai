export function simulate(t, action, attempt) {
  if (action === "RETRY_PAYMENT") {
    if (t.scenario === "retry_success" || t.failureReason === "bank_timeout")
      return { result: "SUCCESS", recovered: t.amount };
    if (t.scenario === "repeated_failure")
      return { result: "RETRY_FAILED", recovered: 0 };
    return {
      result: attempt >= 2 ? "SUCCESS" : "RETRY_FAILED",
      recovered: attempt >= 2 ? t.amount : 0,
    };
  }
  if (
    ["SEND_PAYMENT_LINK", "SEND_REMINDER", "ALTERNATE_PAYMENT_METHOD"].includes(
      action,
    )
  )
    return { result: "SENT", recovered: 0 };
  if (action === "ESCALATE_TO_HUMAN")
    return { result: "ESCALATED", recovered: 0 };
  return { result: "STOPPED", recovered: 0 };
}
