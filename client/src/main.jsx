import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { ShieldCheck, RefreshCw, ArrowUpRight } from "lucide-react";
import "./styles.css";
const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n || 0);
const badge = (x) => (
  <span className={`badge ${String(x).toLowerCase()}`}>
    {String(x).replaceAll("_", " ")}
  </span>
);
function App() {
  const [summary, setSummary] = useState(),
    [tx, setTx] = useState([]),
    [selected, setSelected] = useState(),
    [detail, setDetail] = useState(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = async () => {
    try {
      let [a, b] = await Promise.all([
        fetch(`${API}/dashboard/summary`),
        fetch(`${API}/transactions`),
      ]);
      setSummary(await a.json());
      setTx(await b.json());
    } catch {
      setError("Cannot reach API. Start MongoDB, then the server.");
    }
  };
  useEffect(() => {
    load();
  }, []);
  const batch = async () => {
    setBusy(true);
    try {
      await fetch(`${API}/recovery/process-batch`, { method: "POST" });
      await load();
    } catch {
      setError("Batch processing failed");
    } finally {
      setBusy(false);
    }
  };
  const open = async (id) => {
    setSelected(id);
    setDetail(await fetch(`${API}/transactions/${id}`).then((r) => r.json()));
  };
  if (!summary)
    return (
      <main className="loading">
        Loading PayRecover AI… {error && <p>{error}</p>}
      </main>
    );
  const cards = [
    ["Revenue at risk", money(summary.totalRevenueAtRisk), "amber"],
    ["Recovered", money(summary.totalRevenueRecovered), "green"],
    [
      "Recovery rate",
      `${(summary.recoveryAmountPercent * 100).toFixed(1)}%`,
      "blue",
    ],
    ["Transactions", summary.transactions, "plain"],
    ["Escalated", summary.escalations, "rose"],
    ["Stopped", summary.stoppedActions, "plain"],
  ];
  const graph = [
    { name: "At risk", value: summary.totalRevenueAtRisk },
    { name: "Recovered", value: summary.totalRevenueRecovered },
  ];
  const actions = Object.entries(summary.actionCounts).map(([name, value]) => ({
    name: name.replaceAll("_", " "),
    value,
  }));
  return (
    <main>
      <header>
        <div>
          <p className="eyebrow">RAZORPAY BUILDATHON · TRACK 03</p>
          <h1>
            PayRecover <i>AI</i>
          </h1>
          <p className="sub">
            Bounded revenue recovery with transparent AI decisions.
          </p>
        </div>
        <button onClick={batch} disabled={busy}>
          {busy ? <RefreshCw className="spin" /> : <ArrowUpRight />}
          {busy ? "Processing batch…" : "Process eligible batch"}
        </button>
      </header>
      {error && <div className="error">{error}</div>}
      <section className="cards">
        {cards.map(([k, v, c]) => (
          <article className={`card ${c}`} key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </article>
        ))}
      </section>
      <section className="grid two">
        <article className="panel">
          <h2>Revenue recovery</h2>
          <p>
            Measured from executed recovery actions across the full dataset.
          </p>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={graph}>
              <CartesianGrid strokeDasharray="3 3" stroke="#26344a" />
              <XAxis dataKey="name" stroke="#92a0b6" />
              <YAxis stroke="#92a0b6" />
              <Tooltip formatter={money} />
              <Bar dataKey="value" fill="#35d0a1" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </article>
        <article className="panel">
          <h2>Recovery funnel</h2>
          {Object.entries(summary.funnel).map(([k, v]) => (
            <div className="funnel" key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <hr />
          <div className="metrics">
            <span>
              AI decisions <b>{summary.aiDecisions}</b>
            </span>
            <span>
              Avg confidence{" "}
              <b>{(summary.averageAIConfidence * 100).toFixed(0)}%</b>
            </span>
            <span>
              Blocked by policy <b>{summary.blockedActions}</b>
            </span>
          </div>
        </article>
      </section>
      <section className="grid two">
        <article className="panel">
          <h2>Actions executed</h2>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={actions}>
              <defs>
                <linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#709cff" stopOpacity=".7" />
                  <stop offset="1" stopColor="#709cff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <XAxis dataKey="name" hide />
              <YAxis stroke="#92a0b6" />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#709cff"
                fill="url(#fill)"
              />
            </AreaChart>
          </ResponsiveContainer>
          <div className="legend">
            {actions.map((a) => (
              <span key={a.name}>
                {a.name}: <b>{a.value}</b>
              </span>
            ))}
          </div>
        </article>
        <article className="panel safety">
          <h2>
            <ShieldCheck /> Safety controls
          </h2>
          <p>AI recommends. The guardrail engine authorizes.</p>
          <div>
            <b>{summary.retryLimitViolationsPrevented}</b> retry limits enforced
          </div>
          <div>
            <b>{summary.duplicateActionsPrevented}</b> duplicate attempts
            prevented
          </div>
          <div>
            <b>{summary.lowConfidenceEscalations}</b> low-confidence escalations
          </div>
          <small>
            Try <code>TXN_DEMO_POLICY_BLOCK</code> to see a retry recommendation
            rejected and escalated.
          </small>
        </article>
      </section>
      <section className="panel table">
        <h2>Recent recovery cases</h2>
        <table>
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Amount</th>
              <th>Problem</th>
              <th>Status</th>
              <th>Recovery</th>
            </tr>
          </thead>
          <tbody>
            {tx.slice(0, 18).map((t) => (
              <tr onClick={() => open(t.transactionId)} key={t.transactionId}>
                <td>
                  <b>{t.transactionId}</b>
                  <small>{t.customerId}</small>
                </td>
                <td>{money(t.amount)}</td>
                <td>{t.failureReason?.replaceAll("_", " ")}</td>
                <td>{badge(t.status)}</td>
                <td>
                  {t.recoveredAmount
                    ? money(t.recoveredAmount)
                    : badge(t.recoveryStatus)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {selected && detail && (
        <Detail
          data={detail}
          close={() => {
            setSelected(null);
            setDetail(null);
          }}
        />
      )}
    </main>
  );
}
function Detail({ data, close }) {
  let { transaction: t, decisions, actions, audit } = data;
  return (
    <div className="overlay">
      <aside>
        <button className="close" onClick={close}>
          ×
        </button>
        <p className="eyebrow">TRANSACTION CASE FILE</p>
        <h2>{t.transactionId}</h2>
        <h1>{money(t.amount)}</h1>
        <div className="detailgrid">
          <span>
            Payment method <b>{t.paymentMethod}</b>
          </span>
          <span>
            Failure reason <b>{t.failureReason}</b>
          </span>
          <span>
            Retries <b>{t.retryCount}</b>
          </span>
          <span>
            Recovered <b>{money(t.recoveredAmount)}</b>
          </span>
        </div>
        <h3>Decision & guardrails</h3>
        {decisions.map((d) => (
          <div className="decision" key={d._id}>
            <b>{d.diagnosis.replaceAll("_", " ")}</b>{" "}
            {badge(d.recommendedAction)}
            <p>{d.reason}</p>
            <small>
              {d.source} · confidence {(d.confidence * 100).toFixed(0)}% ·{" "}
              {d.policyDecision}: {d.policyReason}
            </small>
          </div>
        ))}
        <h3>Audit timeline</h3>
        <ol>
          {audit.map((a) => (
            <li key={a._id}>
              <b>{a.event.replaceAll("_", " ")}</b>
              <small>
                {new Date(a.timestamp).toLocaleString()} · {a.actor}
              </small>
            </li>
          ))}
        </ol>
        <h3>Actions</h3>
        {actions.map((a) => (
          <p key={a._id}>
            {badge(a.action)} {a.result}{" "}
            {a.amountRecovered ? money(a.amountRecovered) : ""}
          </p>
        ))}
      </aside>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
