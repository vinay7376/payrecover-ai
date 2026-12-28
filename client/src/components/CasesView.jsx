import { useMemo, useState } from "react";
import {
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Sparkles,
} from "lucide-react";
import { StatusPill } from "./Icons.jsx";
import {
  formatINR,
  humanize,
  exportTransactionsCSV,
  DEMO_IDS,
} from "../lib/format.js";

const PAGE_SIZE = 14;

export function CasesView({
  transactions,
  onOpenCase,
  onQuickProcess,
  processingId,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [recoveryFilter, setRecoveryFilter] = useState("ALL");
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [demoOnly, setDemoOnly] = useState(false);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (demoOnly && !String(t.transactionId).startsWith("TXN_DEMO_")) return false;
        if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
        if (recoveryFilter !== "ALL" && t.recoveryStatus !== recoveryFilter) return false;
        if (methodFilter !== "ALL" && t.paymentMethod !== methodFilter) return false;
        if (q) {
          const hay = `${t.transactionId} ${t.customerId} ${t.customerName || ""} ${t.failureReason || ""} ${t.scenario || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let av = a[sortBy];
        let bv = b[sortBy];
        if (sortBy === "createdAt") {
          av = new Date(av || 0).getTime();
          bv = new Date(bv || 0).getTime();
        }
        return sortDir === "asc" ? (av > bv ? 1 : -1) : av < bv ? 1 : -1;
      });
  }, [transactions, search, statusFilter, recoveryFilter, methodFilter, demoOnly, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const slice = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
    setPage(1);
  };

  return (
    <div className="view-stack">
      <div className="card toolbar-card">
        <div className="toolbar-top">
          <div className="search-field">
            <Search size={15} />
            <input
              type="text"
              placeholder="Search by txn ID, customer, name, or failure reason…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="filter-group">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by payment status"
            >
              <option value="ALL">All statuses</option>
              <option value="FAILED">Failed</option>
              <option value="ABANDONED">Abandoned</option>
              <option value="OVERDUE">Overdue</option>
              <option value="RECOVERED">Recovered</option>
            </select>
            <select
              value={recoveryFilter}
              onChange={(e) => {
                setRecoveryFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by recovery status"
            >
              <option value="ALL">All recovery</option>
              <option value="PENDING">Pending</option>
              <option value="ATTEMPTED">Attempted</option>
              <option value="ESCALATED">Escalated</option>
              <option value="RECOVERED">Recovered</option>
              <option value="STOPPED">Stopped</option>
            </select>
            <select
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by payment method"
            >
              <option value="ALL">All rails</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="NETBANKING">NetBanking</option>
            </select>
            <button
              className={`btn btn-ghost ${demoOnly ? "active-toggle" : ""}`}
              onClick={() => {
                setDemoOnly((v) => !v);
                setPage(1);
              }}
            >
              <Sparkles size={14} />
              Demo cases
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => exportTransactionsCSV(filtered)}
              disabled={!filtered.length}
            >
              <Download size={14} />
              Export CSV
            </button>
          </div>
        </div>
        <div className="quick-chip-bar">
          <span className="muted-label">{filtered.length} matching records</span>
          <div className="chip-row">
            {DEMO_IDS.map((d) => (
              <button
                key={d.id}
                className="demo-chip subtle"
                onClick={() => onOpenCase(d.id)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card table-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Transaction & Customer</th>
                <th>
                  <button className="th-sort" onClick={() => toggleSort("amount")}>
                    Amount <ArrowUpDown size={12} />
                  </button>
                </th>
                <th>Rail</th>
                <th>Failure reason</th>
                <th>
                  <button className="th-sort" onClick={() => toggleSort("retryCount")}>
                    Retries <ArrowUpDown size={12} />
                  </button>
                </th>
                <th>Status</th>
                <th>Recovery</th>
                <th className="align-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {slice.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty-cell">
                    No transactions match your filters. Try clearing search or toggles.
                  </td>
                </tr>
              ) : (
                slice.map((t) => {
                  const canRun =
                    t.status !== "RECOVERED" &&
                    !["RECOVERED", "ESCALATED", "STOPPED"].includes(
                      t.recoveryStatus,
                    );
                  return (
                    <tr
                      key={t.transactionId}
                      onClick={() => onOpenCase(t.transactionId)}
                    >
                      <td>
                        <div className="primary-cell mono">{t.transactionId}</div>
                        <div className="secondary-cell">
                          {t.customerName || t.customerId}
                          {t.customerHistory?.optedOut && (
                            <span className="inline-flag">Opted out</span>
                          )}
                        </div>
                      </td>
                      <td className="mono strong-cell">{formatINR(t.amount)}</td>
                      <td>
                        <span className="rail-tag">{t.paymentMethod}</span>
                      </td>
                      <td>{humanize(t.failureReason)}</td>
                      <td className="mono">{t.retryCount} / 2</td>
                      <td>
                        <StatusPill value={t.status} />
                      </td>
                      <td>
                        {t.recoveredAmount > 0 ? (
                          <span className="recovered-text mono">
                            +{formatINR(t.recoveredAmount)}
                          </span>
                        ) : (
                          <StatusPill value={t.recoveryStatus} />
                        )}
                      </td>
                      <td className="align-right" onClick={(e) => e.stopPropagation()}>
                        {canRun ? (
                          <button
                            className="btn-xs"
                            disabled={processingId === t.transactionId}
                            onClick={() => onQuickProcess(t.transactionId)}
                          >
                            {processingId === t.transactionId ? "Running…" : "Run"}
                          </button>
                        ) : (
                          <button
                            className="btn-xs ghost"
                            onClick={() => onOpenCase(t.transactionId)}
                          >
                            Inspect
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>
            Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
          </span>
          <div className="page-btns">
            <button
              className="btn-xs ghost"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              className="btn-xs ghost"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
