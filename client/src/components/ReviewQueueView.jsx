import { useState } from "react";
import { ShieldAlert, Check, Send, Ban, Eye } from "lucide-react";
import { StatusPill } from "./Icons.jsx";
import { formatINR, humanize, shortTime } from "../lib/format.js";

export function ReviewQueueView({
  transactions,
  onOpenCase,
  onResolveReview,
  resolvingId,
}) {
  const [notes, setNotes] = useState({});
  const queue = transactions
    .filter((t) => t.recoveryStatus === "ESCALATED" && t.status !== "RECOVERED")
    .sort((a, b) => b.amount - a.amount);

  if (queue.length === 0) {
    return (
      <div className="card empty-state">
        <ShieldAlert size={32} className="muted-icon" />
        <h3>Human review queue is clear</h3>
        <p>
          High-value payments, max-retry blocks, and low-confidence cases routed
          to ops will appear here once you process a batch or simulate an event.
        </p>
      </div>
    );
  }

  return (
    <div className="view-stack">
      <div className="section-banner">
        <div>
          <h3>{queue.length} cases awaiting ops sign-off</h3>
          <p>
            Every decision here is recorded in the immutable audit log under
            actor <code>USER</code>.
          </p>
        </div>
      </div>

      <div className="queue-grid">
        {queue.map((t) => (
          <article className="card queue-card" key={t.transactionId}>
            <div className="queue-top">
              <div>
                <span className="mono tx-id">{t.transactionId}</span>
                <h4>{t.customerName || t.customerId}</h4>
                <small>
                  {t.paymentMethod} · {humanize(t.failureReason)} · Retries:{" "}
                  {t.retryCount}
                </small>
              </div>
              <div className="queue-amount">
                <strong className="mono">{formatINR(t.amount)}</strong>
                <StatusPill value={t.riskLevel || "HIGH"} />
              </div>
            </div>

            <div className="queue-meta">
              <span>Created {shortTime(t.createdAt)}</span>
              <span>Channel: {t.recommendedChannel || "OPS_QUEUE"}</span>
            </div>

            <input
              type="text"
              className="note-input"
              placeholder="Optional ops review note (e.g., Verified with merchant finance)…"
              value={notes[t.transactionId] || ""}
              onChange={(e) =>
                setNotes((prev) => ({ ...prev, [t.transactionId]: e.target.value }))
              }
            />

            <div className="queue-actions">
              <button
                className="btn btn-primary"
                disabled={resolvingId === t.transactionId}
                onClick={() =>
                  onResolveReview(
                    t.transactionId,
                    "APPROVE_RETRY",
                    notes[t.transactionId] || "",
                  )
                }
              >
                <Check size={14} /> Approve retry
              </button>
              <button
                className="btn btn-secondary"
                disabled={resolvingId === t.transactionId}
                onClick={() =>
                  onResolveReview(
                    t.transactionId,
                    "SEND_PAYMENT_LINK",
                    notes[t.transactionId] || "",
                  )
                }
              >
                <Send size={14} /> Send link
              </button>
              <button
                className="btn btn-danger-ghost"
                disabled={resolvingId === t.transactionId}
                onClick={() =>
                  onResolveReview(
                    t.transactionId,
                    "STOP",
                    notes[t.transactionId] || "",
                  )
                }
              >
                <Ban size={14} /> Stop
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => onOpenCase(t.transactionId)}
              >
                <Eye size={14} /> Case
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
