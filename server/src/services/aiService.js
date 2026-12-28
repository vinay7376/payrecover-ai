import { z } from "zod";
import { env } from "../config/env.js";
import { retrieveContext } from "./ragService.js";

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

export function buildRecoveryStrategy(t, recommendedAction) {
  if (recommendedAction === "STOP") {
    return {
      recommendedChannel: "NONE",
      optimalRetryWindow: "No outreach",
      estimatedRecoveryProbability: 0,
    };
  }
  if (recommendedAction === "ESCALATE_TO_HUMAN") {
    return {
      recommendedChannel: "OPS_QUEUE",
      optimalRetryWindow: "Within 2 hours (manual)",
      estimatedRecoveryProbability: t.amount >= env.highValueThreshold ? 0.62 : 0.41,
    };
  }
  if (recommendedAction === "RETRY_PAYMENT") {
    const isTransient = ["bank_timeout", "gateway_timeout", "temporary_bank_failure"].includes(
      t.failureReason,
    );
    return {
      recommendedChannel: "AUTO_RETRY",
      optimalRetryWindow: isTransient ? "In 15 minutes" : "In 4 hours",
      estimatedRecoveryProbability:
        t.failureReason === "bank_timeout"
          ? 0.82
          : t.failureReason === "gateway_timeout"
            ? 0.74
            : 0.56,
    };
  }
  if (recommendedAction === "ALTERNATE_PAYMENT_METHOD") {
    const altMethod = t.paymentMethod === "UPI" ? "CARD" : "UPI";
    return {
      recommendedChannel: `WHATSAPP · ${altMethod} link`,
      optimalRetryWindow: "Next business day, 10:00 AM",
      estimatedRecoveryProbability: 0.49,
    };
  }
  if (recommendedAction === "SEND_REMINDER") {
    return {
      recommendedChannel: t.status === "OVERDUE" ? "EMAIL + WHATSAPP" : "WHATSAPP",
      optimalRetryWindow: t.status === "ABANDONED" ? "In 30 minutes" : "In 24 hours",
      estimatedRecoveryProbability: t.status === "ABANDONED" ? 0.44 : 0.52,
    };
  }
  return {
    recommendedChannel: "SMS + EMAIL link",
    optimalRetryWindow: "Immediate",
    estimatedRecoveryProbability: 0.51,
  };
}

export function fallbackDecision(t, error = "AI not configured", ragContext = null) {
  let recommended_action = "SEND_PAYMENT_LINK";
  let diagnosis = "payment_recovery_required";
  let confidence = 0.74;
  let risk_level = "MEDIUM";
  let explanation = "Payment failure requires a guided customer payment link.";

  if (t.customerHistory?.optedOut) {
    recommended_action = "STOP";
    diagnosis = "customer_opted_out";
    confidence = 0.99;
    risk_level = "LOW";
    explanation = "Customer has opted out of recovery outreach; cease all automated attempts.";
  } else if (t.amount >= env.highValueThreshold || t.scenario === "high_value") {
    recommended_action = "ESCALATE_TO_HUMAN";
    diagnosis = "high_value_payment";
    confidence = 0.92;
    risk_level = "HIGH";
    explanation = `Transaction value (₹${Number(t.amount).toLocaleString("en-IN")}) exceeds auto-action threshold and requires ops review.`;
  } else if (
    ["bank_timeout", "gateway_timeout", "temporary_bank_failure"].includes(
      t.failureReason,
    )
  ) {
    recommended_action = "RETRY_PAYMENT";
    diagnosis = "temporary_processor_failure";
    confidence = 0.86;
    risk_level = "LOW";
    explanation = "Transient issuer/gateway timeout detected; scheduled retry has high success likelihood.";
  } else if (t.status === "ABANDONED" || t.status === "OVERDUE") {
    recommended_action = "SEND_REMINDER";
    diagnosis =
      t.status === "ABANDONED"
        ? "checkout_abandonment"
        : "invoice_overdue";
    confidence = 0.81;
    risk_level = "MEDIUM";
    explanation =
      t.status === "ABANDONED"
        ? "Customer exited before completing checkout; send a gentle reminder with cart link."
        : "Invoice crossed due date; dispatch a structured payment reminder.";
  } else if (t.failureReason === "insufficient_funds") {
    recommended_action = "ALTERNATE_PAYMENT_METHOD";
    diagnosis = "insufficient_balance";
    confidence = 0.78;
    risk_level = "MEDIUM";
    explanation = "Insufficient balance on primary instrument; suggest switching payment method.";
  } else if (t.failureReason === "subscription_charge_failed") {
    recommended_action = "SEND_PAYMENT_LINK";
    diagnosis = "subscription_renewal_failure";
    confidence = 0.79;
    risk_level = "MEDIUM";
    explanation = "Recurring mandate charge failed; send one-click renewal link to prevent churn.";
  }

  const primaryCitation = ragContext?.playbooks?.[0];
  const citationNote = primaryCitation ? ` Cited: ${primaryCitation.id}.` : "";
  const strategy = buildRecoveryStrategy(t, recommended_action);

  return {
    diagnosis,
    revenue_at_risk: t.amount,
    recommended_action,
    reason: `${explanation}${citationNote} (${error}).`,
    confidence,
    risk_level,
    max_retries: env.maxRetries,
    source: "FALLBACK",
    ragMode: ragContext?.mode || "TF_IDF_HYBRID",
    citations: ragContext?.playbooks || [],
    similarCases: ragContext?.similarCases || {
      similarCount: 0,
      recoveredCount: 0,
      recoveryRate: 0,
      sampleIds: [],
    },
    ...strategy,
  };
}

export async function diagnose(t) {
  const ragContext = await retrieveContext(t, { topK: 3, includeSimilar: true });

  if (!env.openaiKey) return fallbackDecision(t, "AI not configured", ragContext);
  try {
    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({ apiKey: env.openaiKey });
    const playbookBlock = ragContext.playbooks
      .map((p) => `[${p.id}] ${p.title} (${p.category}): ${p.snippet}`)
      .join("\n");
    const historyBlock = `Similar historical cases with ${t.failureReason}: ${ragContext.similarCases.recoveredCount}/${ragContext.similarCases.similarCount} recovered (${Math.round(ragContext.similarCases.recoveryRate * 100)}%).`;

    const response = await client.chat.completions.create({
      model: env.openaiModel,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are PayRecover AI. Use the retrieved recovery playbooks and historical outcomes below to ground your recommendation. Return ONLY valid JSON matching: diagnosis, revenue_at_risk, recommended_action (${actions.join("|")}), reason (cite relevant playbook IDs like PB_UPI_TIMEOUT), confidence (0-1), risk_level (LOW|MEDIUM|HIGH), max_retries (0-5). Recommend only; never claim execution.\n\nRETRIEVED PLAYBOOKS:\n${playbookBlock}\n\nHISTORICAL EVIDENCE:\n${historyBlock}`,
        },
        { role: "user", content: JSON.stringify(t) },
      ],
      timeout: 8000,
    });
    const parsed = decisionSchema.parse(
      JSON.parse(response.choices[0].message.content),
    );
    const strategy = buildRecoveryStrategy(t, parsed.recommended_action);
    return {
      ...parsed,
      source: "AI",
      ragMode: ragContext.mode,
      citations: ragContext.playbooks,
      similarCases: ragContext.similarCases,
      ...strategy,
    };
  } catch (e) {
    return fallbackDecision(
      t,
      `AI unavailable/invalid: ${String(e.message || "unknown").slice(0, 90)}`,
      ragContext,
    );
  }
}
