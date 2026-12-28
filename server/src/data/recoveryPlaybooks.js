export const RECOVERY_PLAYBOOKS = [
  {
    id: "PB_UPI_TIMEOUT",
    title: "UPI & Issuer Bank Timeout Recovery",
    category: "PLAYBOOK",
    failureReasons: ["bank_timeout", "temporary_bank_failure"],
    paymentMethods: ["UPI", "NETBANKING"],
    recommendedAction: "RETRY_PAYMENT",
    tags: ["timeout", "transient", "upi", "bank", "auto-retry", "cooldown"],
    content:
      "Transient issuer bank or NPCI switch timeouts typically resolve within 10–20 minutes. Schedule an idempotent auto-retry after a 15-minute cooldown while retry count remains below the configured cap. Do not spam immediate back-to-back retries.",
  },
  {
    id: "PB_GATEWAY_TIMEOUT",
    title: "Payment Gateway Timeout & Idempotent Retry",
    category: "PLAYBOOK",
    failureReasons: ["gateway_timeout"],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "RETRY_PAYMENT",
    tags: ["gateway", "timeout", "5xx", "idempotency", "retry"],
    content:
      "When a gateway times out before returning a final settlement status, verify no duplicate capture exists via the idempotency key (transactionId:action:attempt) before scheduling a safe retry. Escalate if the transaction crosses the high-value threshold.",
  },
  {
    id: "PB_INSUFFICIENT_FUNDS",
    title: "Insufficient Balance & Alternate Rail Switching",
    category: "PLAYBOOK",
    failureReasons: ["insufficient_funds"],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "ALTERNATE_PAYMENT_METHOD",
    tags: ["insufficient", "balance", "funds", "alternate", "rail", "whatsapp"],
    content:
      "Blindly retrying an insufficient-funds decline lowers authorization rates and risks issuer penalties. Recommend switching to an alternate payment rail (UPI to Card or Card to UPI) via a payment link sent during the next business morning window.",
  },
  {
    id: "PB_PAYMENT_METHOD_FAILURE",
    title: "Card / Instrument Failure Remediation",
    category: "PLAYBOOK",
    failureReasons: ["payment_method_failure"],
    paymentMethods: ["CARD", "UPI", "NETBANKING"],
    recommendedAction: "SEND_PAYMENT_LINK",
    tags: ["card", "expired", "invalid", "vpa", "instrument", "link"],
    content:
      "Permanent or semi-permanent instrument failures (expired card, invalid VPA, issuer hard decline) should not be auto-retried. Send a hosted payment link via SMS and email so the customer can update their payment method securely.",
  },
  {
    id: "PB_SUBSCRIPTION_FAILURE",
    title: "Recurring Mandate & Subscription Dunning",
    category: "PLAYBOOK",
    failureReasons: ["subscription_charge_failed"],
    paymentMethods: ["UPI", "CARD"],
    recommendedAction: "SEND_PAYMENT_LINK",
    tags: ["subscription", "mandate", "recurring", "churn", "renewal", "dunning"],
    content:
      "Failed recurring mandate charges require proactive churn-prevention outreach. Dispatch a one-click renewal payment link explaining the grace period before downgrading service access, and log all attempts for billing compliance.",
  },
  {
    id: "PB_ABANDONED_CHECKOUT",
    title: "Abandoned Checkout Re-engagement Cadence",
    category: "PLAYBOOK",
    failureReasons: ["checkout_abandoned"],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "SEND_REMINDER",
    tags: ["abandoned", "checkout", "cart", "reminder", "whatsapp"],
    content:
      "Abandoned checkouts are not eligible for silent auto-retry because no charge attempt was authorized. Send a concise reminder with the checkout link within 30 minutes via WhatsApp or email to capture high-intent buyers.",
  },
  {
    id: "PB_OVERDUE_INVOICE",
    title: "Overdue Invoice Collection Policy",
    category: "PLAYBOOK",
    failureReasons: ["invoice_overdue"],
    paymentMethods: ["NETBANKING", "UPI", "CARD"],
    recommendedAction: "SEND_REMINDER",
    tags: ["overdue", "invoice", "b2b", "reminder", "email"],
    content:
      "Overdue invoices require structured, polite reminders rather than automated debit retries. Pair email with a WhatsApp nudge containing the invoice summary and direct payment link, respecting the recovery window expiry.",
  },
  {
    id: "PB_HIGH_VALUE_RISK",
    title: "High-Value Payment Governance",
    category: "RISK_RULE",
    failureReasons: ["bank_timeout", "gateway_timeout", "payment_method_failure"],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "ESCALATE_TO_HUMAN",
    tags: ["high_value", "threshold", "escalation", "human", "review", "risk"],
    content:
      "Transactions at or above the high-value threshold (default ₹10,000) carry elevated financial and reputational exposure. AI must never auto-execute retries on these payments; route them to the Human Review Queue for explicit operator sign-off.",
  },
  {
    id: "PB_RETRY_CAP_POLICY",
    title: "Max Retry Cap & Network Hygiene",
    category: "COMPLIANCE",
    failureReasons: ["bank_timeout", "gateway_timeout", "temporary_bank_failure"],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "ESCALATE_TO_HUMAN",
    tags: ["max_retries", "repeated_failure", "cap", "limit", "blocked", "escalate"],
    content:
      "Repeated retries after reaching the maximum retry cap (default 2 attempts) degrade merchant approval rates and risk network penalties. Automatically block further auto-retries and escalate repeated failures to human operations.",
  },
  {
    id: "PB_CONSENT_OPT_OUT",
    title: "Customer Consent & Opt-Out Suppression",
    category: "COMPLIANCE",
    failureReasons: [
      "bank_timeout",
      "insufficient_funds",
      "payment_method_failure",
      "checkout_abandoned",
      "invoice_overdue",
    ],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "STOP",
    tags: ["opted_out", "consent", "dnd", "suppress", "stop", "compliance"],
    content:
      "When a customer has opted out of recovery communications, all automated retries, reminders, and links must be suppressed immediately. Record the suppression event in the immutable audit trail for compliance verification.",
  },
  {
    id: "PB_RECOVERY_WINDOW",
    title: "Recovery Window Expiry Governance",
    category: "COMPLIANCE",
    failureReasons: ["invoice_overdue", "checkout_abandoned", "bank_timeout"],
    paymentMethods: ["UPI", "CARD", "NETBANKING"],
    recommendedAction: "STOP",
    tags: ["expired", "window", "stale", "stop", "chargeback"],
    content:
      "Outreach or debit retries past the configured recovery window risk customer confusion and chargebacks. Stop automated processing once recoveryWindowEndsAt has passed.",
  },
];
