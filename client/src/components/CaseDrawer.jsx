import { useState } from "react";
import {
  X,
  CheckCircle2,
  XCircle,
  Sparkles,
  Play,
  ShieldCheck,
  Clock,
  Send,
  Ban,
  BookOpen,
} from "lucide-react";
import { StatusPill } from "./Icons.jsx";
import { formatINR, humanize, shortTime } from "../lib/format.js";

export function CaseDrawer({
  data,
  onClose,
  onAnalyze,
  onProcess,
  onResolveReview,
  busyAction,
}) {
  const [note, setNote] = useState("");
  if (!data?.transaction) return null;
  const { transaction: t, decisions = [], actions = [], audit = [] } = data;
  const latestDecision = decisions[0];
  const canProcess =
    t.status !== "RECOVERED" &&
    !["RECOVERED", "STOPPED"].includes(t.recoveryStatus);
  const isEscalated =
    t.recoveryStatus === "ESCALATED" && t.status !== "RECOVERED";

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <p className="kicker">TRANSACTION CASE FILE</p>
            <h2 className="mono">{t.transactionId}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close drawer">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <div className="drawer-hero">
            <div>
              <span className="drawer-amount mono">{formatINR(t.amount)}</span>
              <div className="drawer-customer">
                {t.customerName || t.customerId} · {t.customerEmail || t.customerId}
              </div>
            </div>
            <div className="drawer-pills">
              <StatusPill value={t.status} />
              <StatusPill value={t.recoveryStatus} />
            </div>
          </div>

          <div className="drawer-actions">
            <button
              className="btn btn-secondary"
              disabled={busyAction}
              onClick={() => onAnalyze(t.transactionId)}
            >
              <Sparkles size={14} /> Analyze
            </button>
            <button
              className="btn btn-primary"
              disabled={busyAction || !canProcess}
              onClick={() => onProcess(t.transactionId)}
            >
              <Play size={14} /> Process recovery
            </button>
          </div>

          <div className="meta-grid">
            <div>
              <span>Payment rail</span>
              <strong>{t.paymentMethod}</strong>
            </div>
            <div>
              <span>Failure reason</span>
              <strong>{humanize(t.failureReason)}</strong>
            </div>
            <div>
              <span>Retry attempts</span>
              <strong className="mono">{t.retryCount} / 2</strong>
            </div>
            <div>
              <span>Recovered</span>
              <strong className="mono">{formatINR(t.recoveredAmount)}</strong>
            </div>
            <div>
              <span>Channel strategy</span>
              <strong>{t.recommendedChannel || "Pending diagnosis"}</strong>
            </div>
            <div>
              <span>Optimal window</span>
              <strong>{t.optimalRetryWindow || "—"}</strong>
            </div>
          </div>

          {isEscalated && (
            <section className="drawer-section review-box">
              <h4>Human review resolution</h4>
              <p>This case is escalated. Record an operator decision below.</p>
              <input
                type="text"
                className="note-input"
                placeholder="Reason / ops note…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <div className="queue-actions">
                <button
                  className="btn btn-primary"
                  disabled={busyAction}
                  onClick={() => onResolveReview(t.transactionId, "APPROVE_RETRY", note)}
                >
                  <CheckCircle2 size={14} /> Approve retry
                </button>
                <button
                  className="btn btn-secondary"
                  disabled={busyAction}
                  onClick={() => onResolveReview(t.transactionId, "SEND_PAYMENT_LINK", note)}
                >
                  <Send size={14} /> Send link
                </button>
                <button
                  className="btn btn-danger-ghost"
                  disabled={busyAction}
                  onClick={() => onResolveReview(t.transactionId, "STOP", note)}
                >
                  <Ban size={14} /> Stop
                </button>
              </div>
            </section>
          )}

          {latestDecision?.citations?.length > 0 && (
            <section className="drawer-section">
              <div className="section-row-head">
                <h4 className="with-icon">
                  <BookOpen size={15} className="indigo-icon" />
                  Grounded RAG citations
                </h4>
                <span className="pill pill-pending">
                  {latestDecision.ragMode === "OPENAI_EMBEDDINGS"
                    ? "OpenAI Embeddings"
                    : "TF-IDF KB"}
                </span>
              </div>
              {latestDecision.similarCases?.similarCount > 0 && (
                <div className="rag-evidence">
                  <span>Historical evidence:</span>
                  <strong className="mono">
                    {latestDecision.similarCases.recoveredCount}/
                    {latestDecision.similarCases.similarCount} similar cases recovered (
                    {Math.round((latestDecision.similarCases.recoveryRate || 0) * 100)}%)
                  </strong>
                </div>
              )}
              <div className="citation-list">
                {latestDecision.citations.map((c) => (
                  <div className="citation-card" key={c.id}>
                    <div className="citation-top">
                      <div>
                        <span className="mono citation-id">{c.id}</span>
                        <strong>{c.title}</strong>
                      </div>
                      <span className="citation-score mono">
                        {Math.round((c.score || 0) * 100)}% match
                      </span>
                    </div>
                    <p>{c.snippet}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {latestDecision?.policyChecks?.length > 0 && (
            <section className="drawer-section">
              <h4 className="with-icon">
                <ShieldCheck size={15} className="emerald-icon" />
                Guardrail checklist
              </h4>
              <div className="check-list">
                {latestDecision.policyChecks.map((c) => (
                  <div className={`check-row ${c.passed ? "pass" : "fail"}`} key={c.rule}>
                    {c.passed ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                    <div>
                      <strong>{c.label}</strong>
                      <small>{c.detail}</small>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="drawer-section">
            <h4>Decision history ({decisions.length})</h4>
            {decisions.length === 0 ? (
              <p className="muted-p">No diagnosis recorded yet. Click Analyze or Process recovery.</p>
            ) : (
              decisions.map((d) => (
                <div className="decision-card" key={d._id}>
                  <div className="decision-top">
                    <strong>{humanize(d.diagnosis)}</strong>
                    <StatusPill value={d.policyDecision || d.recommendedAction} />
                  </div>
                  <p>{d.reason}</p>
                  <div className="decision-meta mono">
                    <span>{d.source}</span>
                    <span>{Math.round((d.confidence || 0) * 100)}% conf</span>
                    <span>Req: {d.recommendedAction}</span>
                    {d.finalAction && <span>Final: {d.finalAction}</span>}
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="drawer-section">
            <h4 className="with-icon">
              <Clock size={15} />
              Immutable audit trail ({audit.length})
            </h4>
            {audit.length === 0 ? (
              <p className="muted-p">No audit events recorded yet.</p>
            ) : (
              <ol className="timeline">
                {audit.map((a) => (
                  <li key={a._id}>
                    <div className="timeline-title">
                      <strong>{humanize(a.event)}</strong>
                      <span className={`actor-tag actor-${String(a.actor).toLowerCase()}`}>
                        {a.actor}
                      </span>
                    </div>
                    <small className="mono">{shortTime(a.timestamp)}</small>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {actions.length > 0 && (
            <section className="drawer-section">
              <h4>Executed actions ({actions.length})</h4>
              <div className="action-list">
                {actions.map((a) => (
                  <div className="action-row" key={a._id}>
                    <StatusPill value={a.action} />
                    <span className="mono">{a.result}</span>
                    <strong className="mono">
                      {a.amountRecovered > 0 ? `+${formatINR(a.amountRecovered)}` : "—"}
                    </strong>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
