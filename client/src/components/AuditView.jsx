import { useEffect, useState } from "react";
import { ShieldCheck, RefreshCw, Search, BookOpen } from "lucide-react";
import { api } from "../lib/api.js";
import { formatINR, shortTime, humanize } from "../lib/format.js";

export function AuditView({ summary, onOpenCase }) {
  const [logs, setLogs] = useState([]);
  const [actor, setActor] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [ragQueryText, setRagQueryText] = useState("bank timeout UPI auto retry");
  const [ragResult, setRagResult] = useState(null);
  const [ragMode, setRagMode] = useState("TF_IDF_HYBRID");

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.auditLogs({ actor, search, limit: 150 });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  const runRagSearch = async (e) => {
    if (e) e.preventDefault();
    if (!ragQueryText.trim()) return;
    const res = await api.ragQuery({ query: ragQueryText.trim(), topK: 3 });
    setRagResult(res);
    if (res.mode) setRagMode(res.mode);
  };

  useEffect(() => {
    load();
  }, [actor]);

  useEffect(() => {
    runRagSearch();
  }, []);

  const policy = summary?.policyConfig || {};

  return (
    <div className="view-stack">
      <section className="card policy-banner">
        <div className="policy-banner-head">
          <h3 className="with-icon">
            <ShieldCheck size={17} className="emerald-icon" />
            Active deterministic policy thresholds
          </h3>
          <span className="pill pill-approved">
            <span className="pill-dot" />
            {policy.aiMode || "FALLBACK"} mode
          </span>
        </div>
        <div className="policy-specs">
          <div>
            <span>Max auto retries</span>
            <strong className="mono">{policy.maxRetries ?? 2}</strong>
          </div>
          <div>
            <span>High-value threshold</span>
            <strong className="mono">
              {formatINR(policy.highValueThreshold ?? 10000)}
            </strong>
          </div>
          <div>
            <span>Min AI confidence</span>
            <strong className="mono">
              {Math.round((policy.minConfidence ?? 0.65) * 100)}%
            </strong>
          </div>
          <div>
            <span>Idempotency key</span>
            <strong className="mono">txn:action:attempt</strong>
          </div>
        </div>
      </section>

      <section className="card rag-kb-card">
        <div className="policy-banner-head">
          <h3 className="with-icon">
            <BookOpen size={17} className="indigo-icon" />
            RAG playbook knowledge base
          </h3>
          <span className="pill pill-pending">
            {ragMode === "OPENAI_EMBEDDINGS" ? "OpenAI Embeddings" : "TF-IDF Hybrid"}
          </span>
        </div>
        <form className="rag-search-row" onSubmit={runRagSearch}>
          <div className="search-field">
            <Search size={15} />
            <input
              type="text"
              placeholder="Test retrieval (e.g., high value escalation, opted out, insufficient funds)…"
              value={ragQueryText}
              onChange={(e) => setRagQueryText(e.target.value)}
            />
          </div>
          <button className="btn btn-primary" type="submit">
            Retrieve playbooks
          </button>
        </form>
        {ragResult?.playbooks?.length > 0 && (
          <div className="kb-grid">
            {ragResult.playbooks.map((doc) => (
              <div className="citation-card" key={doc.id}>
                <div className="citation-top">
                  <div>
                    <span className="mono citation-id">{doc.id}</span>
                    <strong>{doc.title}</strong>
                  </div>
                  <span className="citation-score mono">
                    {Math.round((doc.score || 0) * 100)}%
                  </span>
                </div>
                <p>{doc.snippet}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="card toolbar-card">
        <div className="toolbar-top">
          <div className="search-field">
            <Search size={15} />
            <input
              type="text"
              placeholder="Filter audit trail by transaction ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
            />
          </div>
          <div className="filter-group">
            <select
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              aria-label="Filter by actor"
            >
              <option value="ALL">All actors</option>
              <option value="AI">AI</option>
              <option value="POLICY_ENGINE">Policy Engine</option>
              <option value="SYSTEM">System</option>
              <option value="USER">Human Ops</option>
            </select>
            <button className="btn btn-secondary" onClick={load}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="card table-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Transaction</th>
                <th>Actor</th>
                <th>Event</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="empty-cell">
                    Loading audit stream…
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-cell">
                    No audit records yet. Process a batch or simulate a payment event.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log._id}
                    onClick={() => onOpenCase(log.transactionId)}
                  >
                    <td className="mono nowrap">{shortTime(log.timestamp)}</td>
                    <td className="mono primary-cell">{log.transactionId}</td>
                    <td>
                      <span className={`actor-tag actor-${String(log.actor).toLowerCase()}`}>
                        {log.actor}
                      </span>
                    </td>
                    <td className="strong-cell">{humanize(log.event)}</td>
                    <td className="details-cell mono">
                      {log.details
                        ? Object.entries(log.details)
                            .filter(([, v]) => v !== undefined && v !== null && v !== "")
                            .slice(0, 4)
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(" · ")
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
