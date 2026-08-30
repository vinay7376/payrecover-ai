import { z } from "zod";
import { env } from "../config/env.js";
export const actions = [
  "RETRY_PAYMENT",
  "SEND_PAYMENT_LINK",
  "SEND_REMINDER",
  "ALTERNATE_PAYMENT_METHOD",
  "ESCALATE_TO_HUMAN",
  "STOP",
];
export const decisionSchema = z.object({
  diagnosis: z.string().min(2),
  revenue_at_risk: z.number().nonnegative(),
  recommended_action: z.enum(actions),
  reason: z.string().min(4),
  confidence: z.number().min(0).max(1),
  risk_level: z.enum(["LOW", "MEDIUM", "HIGH"]),
  max_retries: z.number().int().min(0).max(5),
});
export function fallbackDecision(t, error = "AI not configured") {
  let recommended_action = "SEND_PAYMENT_LINK",
    diagnosis = "payment_recovery_required",
    confidence = 0.72,
    risk_level = "MEDIUM";
  if (t.customerHistory?.optedOut)
    [recommended_action, diagnosis, confidence, risk_level] = [
      "STOP",
      "customer_opted_out",
      0.99,
      "LOW",
    ];
  else if (t.amount >= env.highValueThreshold || t.scenario === "high_value")
    [recommended_action, diagnosis, confidence, risk_level] = [
      "ESCALATE_TO_HUMAN",
      "high_value_payment",
      0.92,
      "HIGH",
    ];
  else if (
    ["bank_timeout", "gateway_timeout", "temporary_bank_failure"].includes(
      t.failureReason,
    )
  )
    [recommended_action, diagnosis, confidence, risk_level] = [
      "RETRY_PAYMENT",
      "temporary_processor_failure",
      0.86,
      "LOW",
    ];
  else if (t.status === "ABANDONED" || t.status === "OVERDUE")
    [recommended_action, diagnosis, confidence, risk_level] = [
      "SEND_REMINDER",
      "checkout_or_invoice_abandonment",
      0.8,
      "MEDIUM",
    ];
  else if (t.failureReason === "insufficient_funds")
    [recommended_action, diagnosis, confidence, risk_level] = [
      "ALTERNATE_PAYMENT_METHOD",
      "insufficient_balance",
      0.78,
      "MEDIUM",
    ];
  return {
    diagnosis,
    revenue_at_risk: t.amount,
    recommended_action,
    reason: `Fallback policy analysis: ${error}. ${diagnosis.replaceAll("_", " ")}.`,
    confidence,
    risk_level,
    max_retries: env.maxRetries,
    source: "FALLBACK",
  };
}
export async function diagnose(t) {
  if (!env.openaiKey) return fallbackDecision(t);
  try {
    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({ apiKey: env.openaiKey });
    const response = await client.chat.completions.create({
      model: env.openaiModel,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Return ONLY JSON matching: diagnosis, revenue_at_risk, recommended_action (${actions.join("|")}), reason, confidence 0-1, risk_level LOW|MEDIUM|HIGH, max_retries. Recommend only; never claim execution.`,
        },
        { role: "user", content: JSON.stringify(t) },
      ],
      timeout: 8000,
    });
    return {
      ...decisionSchema.parse(JSON.parse(response.choices[0].message.content)),
      source: "AI",
    };
  } catch (e) {
    return fallbackDecision(
      t,
      `AI unavailable/invalid: ${e.message.slice(0, 90)}`,
    );
  }
}
