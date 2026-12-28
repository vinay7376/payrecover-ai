import { useCallback, useEffect, useState } from "react";
import {
  LayoutDashboard,
  FileSearch,
  ShieldAlert,
  ScrollText,
  Zap,
  RotateCcw,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import { api } from "./lib/api.js";
import { formatINR } from "./lib/format.js";
import { BrandMark } from "./components/Icons.jsx";
import { OverviewView } from "./components/OverviewView.jsx";
import { CasesView } from "./components/CasesView.jsx";
import { ReviewQueueView } from "./components/ReviewQueueView.jsx";
import { AuditView } from "./components/AuditView.jsx";
import { SimulatorView } from "./components/SimulatorView.jsx";
import { CaseDrawer } from "./components/CaseDrawer.jsx";
import { Toast } from "./components/Toast.jsx";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "cases", label: "Recovery Cases", icon: FileSearch },
  { id: "review", label: "Human Review", icon: ShieldAlert },
  { id: "audit", label: "Audit & Policy", icon: ScrollText },
  { id: "simulator", label: "Live Simulator", icon: Zap },
];

const VIEW_TITLES = {
  overview: {
    title: "Revenue Overview",
    sub: "Real-time bounded recovery across failed payments, abandoned checkouts, and overdue invoices.",
  },
  cases: {
    title: "Recovery Cases",
    sub: "Search, filter, sort, export, and inspect all transactions in the recovery ledger.",
  },
  review: {
    title: "Human Review Queue",
    sub: "Resolve high-value, max-retry, and low-confidence escalations with full operator audit trails.",
  },
  audit: {
    title: "Audit Trail & Safety",
    sub: "Immutable record of every AI recommendation, policy evaluation, system action, and ops override.",
  },
  simulator: {
    title: "Live Event Simulator",
    sub: "Ingest synthetic payment failures and trace the full Detect → Diagnose → Policy → Audit pipeline.",
  },
};

export function App() {
  const [view, setView] = useState("overview");
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [health, setHealth] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busyBatch, setBusyBatch] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  const navigate = useCallback((nextView) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [s, t, h] = await Promise.all([
        api.summary(),
        api.transactions({ limit: 300 }),
        api.health().catch(() => null),
      ]);
      setSummary(s);
      setTransactions(t);
      setHealth(h);
      setError("");
    } catch (e) {
      setError(e.message || "Cannot reach API. Start MongoDB and the server.");
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCase = async (id) => {
    try {
      const data = await api.transactionDetail(id);
      setDetail(data);
    } catch (e) {
      showToast(e.message || "Failed to load transaction", "error");
    }
  };

  const handleBatch = async () => {
    setBusyBatch(true);
    try {
      const res = await api.processBatch();
      await loadAll();
      showToast(
        `Processed ${res.processed} cases · Recovered ${formatINR(res.recoveredAmount)} (${res.recoveredCount} txns) · Escalated ${res.escalatedCount}`,
        "success",
      );
    } catch (e) {
      showToast(e.message || "Batch processing failed", "error");
    } finally {
      setBusyBatch(false);
    }
  };

  const handleReseed = async () => {
    setBusyBatch(true);
    try {
      const res = await api.reseed();
      setDetail(null);
      await loadAll();
      showToast(`Demo ledger reset with ${res.seeded} synthetic transactions.`, "info");
    } catch (e) {
      showToast(e.message || "Failed to reset seed data", "error");
    } finally {
      setBusyBatch(false);
    }
  };

  const handleAnalyze = async (id) => {
    setBusyAction(true);
    try {
      await api.analyze(id);
      await Promise.all([loadAll(), openCase(id)]);
      showToast(`Diagnosis logged for ${id}.`, "info");
    } catch (e) {
      showToast(e.message || "Analysis failed", "error");
    } finally {
      setBusyAction(false);
    }
  };

  const handleProcess = async (id) => {
    setBusyAction(true);
    setProcessingId(id);
    try {
      const res = await api.process(id);
      await loadAll();
      if (detail?.transaction?.transactionId === id) {
        await openCase(id);
      }
      showToast(
        res.recovered > 0
          ? `${id} recovered ${formatINR(res.recovered)} via ${res.action}.`
          : `${id}: ${res.action} (${res.result}).`,
        res.recovered > 0 ? "success" : "info",
      );
    } catch (e) {
      showToast(e.message || "Processing failed", "error");
    } finally {
      setBusyAction(false);
      setProcessingId(null);
    }
  };

  const handleResolveReview = async (id, resolution, note) => {
    setBusyAction(true);
    setProcessingId(id);
    try {
      const res = await api.review(id, { resolution, note });
      await loadAll();
      if (detail?.transaction?.transactionId === id) {
        await openCase(id);
      }
      showToast(
        res.recovered > 0
          ? `Ops approved retry · Recovered ${formatINR(res.recovered)}.`
          : `Escalation resolved: ${res.action} (${res.result}).`,
        "success",
      );
    } catch (e) {
      showToast(e.message || "Failed to resolve escalation", "error");
    } finally {
      setBusyAction(false);
      setProcessingId(null);
    }
  };

  const handleSimulate = async (payload) => {
    setBusyAction(true);
    try {
      const res = await api.simulateEvent(payload);
      await loadAll();
      showToast(
        `Ingested ${res.transaction.transactionId} → ${res.outcome?.result || "PENDING"}.`,
        res.outcome?.recovered > 0 ? "success" : "info",
      );
      return res;
    } catch (e) {
      showToast(e.message || "Simulation failed", "error");
      return null;
    } finally {
      setBusyAction(false);
    }
  };

  if (!summary) {
    return (
      <div className="boot-screen">
        <BrandMark />
        <h1>PayRecover</h1>
        <p>{error || "Connecting to recovery ledger…"}</p>
      </div>
    );
  }

  const currentHeader = VIEW_TITLES[view] || VIEW_TITLES.overview;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <BrandMark />
          <div>
            <div className="brand-name">
              PayRecover <em>AI</em>
            </div>
            <div className="brand-sub">Operations Console</div>
          </div>
        </div>

        <nav className="nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${view === id ? "active" : ""}`}
              onClick={() => navigate(id)}
            >
              <Icon size={16} />
              <span>{label}</span>
              {id === "review" && summary.pendingReviewCount > 0 && (
                <span className="nav-badge">{summary.pendingReviewCount}</span>
              )}
              {id === "cases" && (
                <span className="nav-count">{summary.transactions}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="status-card">
            <div className="status-row">
              <span className="live-dot" />
              <strong>{health?.ok ? "API Connected" : "Degraded"}</strong>
            </div>
            <small className="mono">
              {health?.aiMode === "OPENAI"
                ? `OpenAI · ${health.model}`
                : "Deterministic fallback"}
            </small>
          </div>
          <div className="sidebar-note">
            <span>Razorpay Buildathon · Track 03</span>
            <span>Synthetic INR Sandbox</span>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div>
            <h1>{currentHeader.title}</h1>
            <p>{currentHeader.sub}</p>
          </div>
          <div className="topbar-actions">
            <button
              className="btn btn-secondary"
              onClick={handleReseed}
              disabled={busyBatch}
              title="Reset and re-seed 110 demo transactions"
            >
              <RotateCcw size={14} />
              Reset demo
            </button>
            <button
              className="btn btn-primary"
              onClick={handleBatch}
              disabled={busyBatch || summary.eligibleCount === 0}
            >
              {busyBatch ? (
                <RefreshCw size={14} className="spin" />
              ) : (
                <ArrowUpRight size={15} />
              )}
              {busyBatch ? "Processing…" : "Process batch"}
            </button>
          </div>
        </header>

        {error && <div className="error-banner">{error}</div>}

        <main className="content">
          {view === "overview" && (
            <OverviewView
              summary={summary}
              onNavigate={navigate}
              onOpenCase={openCase}
              onProcessBatch={handleBatch}
              busy={busyBatch}
            />
          )}
          {view === "cases" && (
            <CasesView
              transactions={transactions}
              onOpenCase={openCase}
              onQuickProcess={handleProcess}
              processingId={processingId}
            />
          )}
          {view === "review" && (
            <ReviewQueueView
              transactions={transactions}
              onOpenCase={openCase}
              onResolveReview={handleResolveReview}
              resolvingId={processingId}
            />
          )}
          {view === "audit" && (
            <AuditView summary={summary} onOpenCase={openCase} />
          )}
          {view === "simulator" && (
            <SimulatorView
              onSimulate={handleSimulate}
              onOpenCase={openCase}
              busy={busyAction}
            />
          )}
        </main>
      </div>

      {detail && (
        <CaseDrawer
          data={detail}
          onClose={() => setDetail(null)}
          onAnalyze={handleAnalyze}
          onProcess={handleProcess}
          onResolveReview={handleResolveReview}
          busyAction={busyAction}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
