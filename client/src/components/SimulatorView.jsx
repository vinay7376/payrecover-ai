import { useState } from "react";
import { Zap, CheckCircle2, ShieldAlert, ArrowRight } from "lucide-react";
import { StatusPill } from "./Icons.jsx";
import { formatINR, humanize } from "../lib/format.js";

const PRESETS = [
  {
    label: "Bank timeout (Auto-recover)",
    values: {
      customerName: "Riya Verma",
      amount: 3450,
      status: "FAILED",
      paymentMethod: "UPI",
      failureReason: "bank_timeout",
      retryCount: 0,
      optedOut: false,
      expired: false,
    },
  },
  {
    label: "High-value (Escalate)",
    values: {
      customerName: "Vikram Oberoi",
      amount: 28500,
      status: "FAILED",
      paymentMethod: "CARD",
      failureReason: "gateway_timeout",
      retryCount: 0,
      optedOut: false,
      expired: false,
    },
  },
  {
    label: "Max retries (Policy block)",
    values: {
      customerName: "Devika Nair",
      amount: 1899,
      status: "FAILED",
      paymentMethod: "UPI",
      failureReason: "bank_timeout",
      retryCount: 2,
      optedOut: false,
      expired: false,
    },
  },
  {
    label: "Opted-out customer (Stop)",
    values: {
      customerName: "Arjun Rao",
      amount: 2200,
      status: "FAILED",
      paymentMethod: "NETBANKING",
      failureReason: "insufficient_funds",
      retryCount: 0,
      optedOut: true,
      expired: false,
    },
  },
];

export function SimulatorView({ onSimulate, onOpenCase, busy }) {
  const [form, setForm] = useState(PRESETS[0].values);
  const [lastResult, setLastResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const res = await onSimulate({ ...form, amount: Number(form.amount) });
    if (res) setLastResult(res);
  };

  return (
    <div className="split-grid equal">
      <form className="card sim-card" onSubmit={handleSubmit}>
        <div className="card-header">
          <div>
            <h3>Simulate failed payment event</h3>
            <p>
              Trigger a live webhook-like event and watch Detect → Diagnose →
              Policy → Execute → Audit run end to end.
            </p>
          </div>
        </div>

        <div className="chip-row preset-row">
          {PRESETS.map((p) => (
            <button
              type="button"
              key={p.label}
              className="demo-chip"
              onClick={() => setForm(p.values)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="form-grid">
          <label>
            Customer name
            <input
              type="text"
              required
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            />
          </label>
          <label>
            Amount (INR)
            <input
              type="number"
              min="1"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
          </label>
          <label>
            Event status
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="FAILED">Failed</option>
              <option value="ABANDONED">Abandoned checkout</option>
              <option value="OVERDUE">Overdue invoice</option>
              <option value="PENDING">Pending</option>
            </select>
          </label>
          <label>
            Payment rail
            <select
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
            >
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="NETBANKING">NetBanking</option>
            </select>
          </label>
          <label>
            Failure reason
            <select
              value={form.failureReason}
              onChange={(e) => setForm({ ...form, failureReason: e.target.value })}
            >
              <option value="bank_timeout">Bank timeout</option>
              <option value="gateway_timeout">Gateway timeout</option>
              <option value="temporary_bank_failure">Temporary bank failure</option>
              <option value="insufficient_funds">Insufficient funds</option>
              <option value="payment_method_failure">Payment method failure</option>
              <option value="checkout_abandoned">Checkout abandoned</option>
              <option value="invoice_overdue">Invoice overdue</option>
              <option value="subscription_charge_failed">Subscription charge failed</option>
            </select>
          </label>
          <label>
            Previous retries
            <input
              type="number"
              min="0"
              max="5"
              value={form.retryCount}
              onChange={(e) =>
                setForm({ ...form, retryCount: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <div className="toggle-row">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.optedOut}
              onChange={(e) => setForm({ ...form, optedOut: e.target.checked })}
            />
            Customer opted out
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.expired}
              onChange={(e) => setForm({ ...form, expired: e.target.checked })}
            />
            Recovery window expired
          </label>
        </div>

        <button className="btn btn-primary full-width" type="submit" disabled={busy}>
          <Zap size={15} />
          {busy ? "Running recovery pipeline…" : "Ingest & run recovery pipeline"}
        </button>
      </form>

      <div className="card trace-card">
        <div className="card-header">
          <div>
            <h3>Live pipeline trace</h3>
            <p>Real-time execution summary returned directly from the server.</p>
          </div>
        </div>

        {!lastResult ? (
          <div className="empty-state compact">
            <Zap size={28} className="muted-icon" />
            <h4>Ready to simulate</h4>
            <p>Pick a preset and fire an event to inspect every RAG citation and guardrail check.</p>
          </div>
        ) : (
          <div className="trace-result">
            <div className="trace-head">
              <div>
                <span className="mono tx-id">{lastResult.transaction.transactionId}</span>
                <h4 className="mono">{formatINR(lastResult.transaction.amount)}</h4>
              </div>
              <StatusPill value={lastResult.outcome?.result || lastResult.transaction.status} />
            </div>

            <div className="trace-steps">
              <div className="trace-step">
                <CheckCircle2 size={15} className="emerald-icon" />
                <div>
                  <strong>1. Detected</strong>
                  <span>
                    {lastResult.transaction.paymentMethod} ·{" "}
                    {humanize(lastResult.transaction.failureReason)}
                  </span>
                </div>
              </div>
              {lastResult.outcome && (
                <>
                  {lastResult.outcome.decision.citations?.length > 0 && (
                    <div className="trace-step">
                      <CheckCircle2 size={15} className="indigo-icon" />
                      <div>
                        <strong>
                          2. RAG retrieved ({lastResult.outcome.decision.ragMode === "OPENAI_EMBEDDINGS" ? "Embeddings" : "TF-IDF"})
                        </strong>
                        <span>
                          {lastResult.outcome.decision.citations
                            .map((c) => c.id)
                            .join(", ")}
                          {lastResult.outcome.decision.similarCases?.similarCount > 0
                            ? ` · ${lastResult.outcome.decision.similarCases.recoveredCount}/${lastResult.outcome.decision.similarCases.similarCount} similar recovered`
                            : ""}
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="trace-step">
                    <CheckCircle2 size={15} className="indigo-icon" />
                    <div>
                      <strong>
                        3. Diagnosed ({lastResult.outcome.decision.source})
                      </strong>
                      <span>
                        Recommended{" "}
                        <code>{lastResult.outcome.decision.recommendedAction}</code> (
                        {Math.round(lastResult.outcome.decision.confidence * 100)}% conf)
                      </span>
                    </div>
                  </div>
                  <div className="trace-step">
                    {lastResult.outcome.policy.allowed ? (
                      <CheckCircle2 size={15} className="emerald-icon" />
                    ) : (
                      <ShieldAlert size={15} className="amber-icon" />
                    )}
                    <div>
                      <strong>
                        4. Policy {lastResult.outcome.policy.decision}
                      </strong>
                      <span>{humanize(lastResult.outcome.policy.reason)}</span>
                    </div>
                  </div>
                  <div className="trace-step">
                    <CheckCircle2 size={15} className="emerald-icon" />
                    <div>
                      <strong>5. Final action: {lastResult.outcome.action}</strong>
                      <span>
                        Result: {lastResult.outcome.result}
                        {lastResult.outcome.recovered > 0
                          ? ` · Recovered ${formatINR(lastResult.outcome.recovered)}`
                          : ""}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              className="btn btn-secondary full-width"
              onClick={() => onOpenCase(lastResult.transaction.transactionId)}
            >
              Open full case file & audit log
              <ArrowRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
