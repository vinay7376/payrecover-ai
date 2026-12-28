import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import {
  ShieldCheck,
  TrendingUp,
  AlertCircle,
  Clock,
  Sparkles,
  ArrowRight,
  Ban,
  CheckCircle2,
} from "lucide-react";
import { formatINR, formatCompactINR, humanize, DEMO_IDS } from "../lib/format.js";

const METHOD_COLORS = {
  UPI: "#0F766E",
  CARD: "#2D4A8A",
  NETBANKING: "#B45309",
};

function CustomTooltip({ active, payload, label, currency = false }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{label}</div>
      {payload.map((entry) => (
        <div className="chart-tooltip-row" key={entry.dataKey}>
          <span
            className="chart-tooltip-dot"
            style={{ background: entry.color || entry.fill }}
          />
          <span>{entry.name}</span>
          <strong>
            {currency ? formatINR(entry.value) : entry.value.toLocaleString("en-IN")}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function OverviewView({
  summary,
  onNavigate,
  onOpenCase,
  onProcessBatch,
  busy,
}) {
  const recoveryPct = Math.round((summary.recoveryAmountPercent || 0) * 1000) / 10;
  const txRatePct = Math.round((summary.recoveryRate || 0) * 1000) / 10;
  const confidencePct = Math.round((summary.averageAIConfidence || 0) * 100);

  const failureData = (summary.byFailureReason || []).slice(0, 7).map((r) => ({
    name: humanize(r.reason),
    "At risk": Math.max(0, r.amountAtRisk - r.amountRecovered),
    Recovered: r.amountRecovered,
  }));

  const SHORT_ACTION_LABELS = {
    RETRY_PAYMENT: "Retry",
    SEND_PAYMENT_LINK: "Pay link",
    SEND_REMINDER: "Reminder",
    ALTERNATE_PAYMENT_METHOD: "Alt rail",
    ESCALATE_TO_HUMAN: "Escalate",
    STOP: "Stop",
  };

  const actionData = Object.entries(summary.actionCounts || {}).map(
    ([name, count]) => ({
      name: SHORT_ACTION_LABELS[name] || humanize(name),
      count,
      fill:
        name === "RETRY_PAYMENT"
          ? "#0F766E"
          : name === "ESCALATE_TO_HUMAN"
            ? "#B45309"
            : name === "STOP"
              ? "#BE123C"
              : "#2D4A8A",
    }),
  );

  const funnelBase = Math.max(summary.funnel?.atRisk || 1, 1);
  const funnelSteps = [
    {
      label: "Detected at risk",
      value: summary.funnel?.atRisk || 0,
      hint: "Unique recovery cases",
      color: "#334155",
    },
    {
      label: "Diagnosed by engine",
      value: summary.funnel?.diagnosed || 0,
      hint: `${summary.aiSourceCount || 0} AI · ${summary.fallbackSourceCount || 0} Fallback`,
      color: "#2D4A8A",
    },
    {
      label: "Policy-checked action",
      value: summary.funnel?.attempted || 0,
      hint: `${summary.blockedActions || 0} blocked by guardrails`,
      color: "#B45309",
    },
    {
      label: "Recovered revenue",
      value: summary.funnel?.recovered || 0,
      hint: `${txRatePct}% transaction rate`,
      color: "#0F766E",
    },
  ];

  const guardrails = [
    {
      label: "Retry limits enforced",
      count: summary.retryLimitViolationsPrevented || 0,
      rule: `Max ${summary.policyConfig?.maxRetries ?? 2} retries`,
    },
    {
      label: "High-value escalations",
      count: summary.highValueEscalations || 0,
      rule: `>= ${formatINR(summary.policyConfig?.highValueThreshold ?? 10000)}`,
    },
    {
      label: "Duplicate actions prevented",
      count: summary.duplicateActionsPrevented || 0,
      rule: "Idempotency lock",
    },
    {
      label: "Low-confidence escalations",
      count: summary.lowConfidenceEscalations || 0,
      rule: `< ${Math.round((summary.policyConfig?.minConfidence ?? 0.65) * 100)}% conf`,
    },
    {
      label: "Opt-out stops",
      count: summary.optedOutStopped || 0,
      rule: "Consent guard",
    },
    {
      label: "Expired window stops",
      count: summary.expiredStopped || 0,
      rule: "Window check",
    },
  ];

  return (
    <div className="view-stack">
      {/* Executive Hero Banner */}
      <section className="hero-strip">
        <div className="hero-main">
          <p className="kicker">BOUNDED RECOVERY WORKFLOW · LIVE MONGODB</p>
          <h2>
            <span>{formatINR(summary.totalRevenueRecovered)}</span> recovered of{" "}
            {formatINR(summary.totalRevenueAtRisk)} at risk
          </h2>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${Math.min(100, recoveryPct)}%` }}
            />
          </div>
          <div className="hero-meta">
            <span className="hero-stat-pill">
              <strong>{recoveryPct}%</strong> recovered
            </span>
            <span className="hero-stat-pill">
              <strong>{summary.eligibleCount}</strong> eligible
            </span>
            <span className="hero-stat-pill">
              <strong>{summary.pendingReviewCount}</strong> in human review
            </span>
          </div>
        </div>
        <div className="hero-actions">
          <button
            className="btn btn-primary"
            onClick={onProcessBatch}
            disabled={busy || summary.eligibleCount === 0}
          >
            <Sparkles size={15} />
            {busy
              ? "Processing…"
              : summary.eligibleCount > 0
                ? `Run batch (${summary.eligibleCount})`
                : "Batch up to date"}
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => onNavigate("simulator")}
          >
            Simulate event
            <ArrowRight size={14} />
          </button>
        </div>
      </section>

      {/* Crisp KPI Strip */}
      <section className="kpi-grid">
        <article className="kpi-card">
          <div className="kpi-head">
            <span>Remaining at risk</span>
            <AlertCircle size={15} className="muted-icon" />
          </div>
          <strong className="mono">{formatCompactINR(summary.remainingRevenueAtRisk)}</strong>
          <small>{summary.transactions - summary.recoveredTransactions} unrecovered cases</small>
        </article>
        <article className="kpi-card kpi-emerald">
          <div className="kpi-head">
            <span>Recovered amount</span>
            <TrendingUp size={15} />
          </div>
          <strong className="mono">{formatINR(summary.totalRevenueRecovered)}</strong>
          <small>{summary.recoveredTransactions} of {summary.transactions} transactions</small>
        </article>
        <article className="kpi-card kpi-indigo">
          <div className="kpi-head">
            <span>Avg AI confidence</span>
            <CheckCircle2 size={15} />
          </div>
          <strong className="mono">{summary.aiDecisions ? `${confidencePct}%` : "—"}</strong>
          <small>{summary.aiDecisions} logged diagnoses</small>
        </article>
        <article className="kpi-card kpi-amber">
          <div className="kpi-head">
            <span>Human review queue</span>
            <Clock size={15} />
          </div>
          <strong className="mono">{summary.pendingReviewCount}</strong>
          <small>{summary.humanResolvedCount || 0} resolved by ops</small>
        </article>
        <article className="kpi-card kpi-rose">
          <div className="kpi-head">
            <span>Blocked by policy</span>
            <Ban size={15} />
          </div>
          <strong className="mono">{summary.blockedActions}</strong>
          <small>{summary.stoppedActions} stopped safely</small>
        </article>
      </section>

      {/* Charts Row */}
      <section className="split-grid">
        <article className="card">
          <div className="card-header">
            <div>
              <h3>Revenue by failure reason</h3>
              <p>Stacked recovered vs remaining exposure across all payment issues.</p>
            </div>
            <div className="chart-legend">
              <span><i style={{ background: "#0F766E" }} />Recovered</span>
              <span><i style={{ background: "#E5E1D8" }} />At risk</span>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart
                data={failureData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEAE4" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatCompactINR(v)}
                  tick={{ fill: "#6B7280", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={132}
                  tick={{ fill: "#374151", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomTooltip currency />} />
                <Bar
                  dataKey="Recovered"
                  stackId="a"
                  fill="#0F766E"
                  radius={[0, 0, 0, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="At risk"
                  stackId="a"
                  fill="#E5E1D8"
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="card">
          <div className="card-header">
            <div>
              <h3>Recovery funnel</h3>
              <p>Unique transaction progression — no double-counted retries.</p>
            </div>
          </div>
          <div className="funnel-list">
            {funnelSteps.map((step) => {
              const pct = Math.max(
                step.value > 0 ? 6 : 0,
                Math.round((step.value / funnelBase) * 100),
              );
              return (
                <div className="funnel-item" key={step.label}>
                  <div className="funnel-item-top">
                    <span className="funnel-label">{step.label}</span>
                    <strong className="mono">{step.value}</strong>
                  </div>
                  <div className="funnel-track">
                    <div
                      className="funnel-bar"
                      style={{ width: `${pct}%`, background: step.color }}
                    />
                  </div>
                  <small>{step.hint}</small>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      {/* Bottom Analytical Row */}
      <section className="split-grid equal">
        <article className="card">
          <div className="card-header">
            <div>
              <h3>Action distribution</h3>
              <p>Discrete outcomes executed or gated by the policy engine.</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={225}>
              <BarChart
                data={actionData}
                margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEAE4" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#4B5563", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#6B7280", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" name="Actions" radius={[6, 6, 0, 0]} barSize={28} isAnimationActive={false}>
                  {actionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="method-strip">
            {(summary.byPaymentMethod || []).map((m) => (
              <div className="method-chip" key={m.method}>
                <span
                  className="method-dot"
                  style={{ background: METHOD_COLORS[m.method] || "#64748B" }}
                />
                <span>{m.method}</span>
                <strong className="mono">{formatCompactINR(m.amountRecovered)}</strong>
                <small>/ {formatCompactINR(m.amountAtRisk)}</small>
              </div>
            ))}
          </div>
        </article>

        <article className="card safety-card">
          <div className="card-header">
            <div>
              <h3 className="with-icon">
                <ShieldCheck size={17} className="emerald-icon" />
                Deterministic guardrails
              </h3>
              <p>AI recommends. Code enforces every limit before execution.</p>
            </div>
          </div>
          <div className="guardrail-grid">
            {guardrails.map((g) => (
              <div className="guardrail-tile" key={g.label}>
                <strong className="mono">{g.count}</strong>
                <span>{g.label}</span>
                <small>{g.rule}</small>
              </div>
            ))}
          </div>
          <div className="demo-shortcuts">
            <span className="demo-title">Inspect flagship cases</span>
            <div className="chip-row">
              {DEMO_IDS.map((d) => (
                <button
                  key={d.id}
                  className="demo-chip"
                  onClick={() => onOpenCase(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
