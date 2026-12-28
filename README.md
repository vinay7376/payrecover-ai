# PayRecover AI

[![Live Demo](https://img.shields.io/badge/Live%20Demo-payrecover--ai.onrender.com-0F766E?style=flat-square)](https://payrecover-ai-uee5.onrender.com)
[![API Health](https://img.shields.io/badge/API%20Health-Online-2D4A8A?style=flat-square)](https://payrecover-ai-api.onrender.com/health)
[![Tests](https://img.shields.io/badge/Tests-25%20passing-0F766E?style=flat-square)](#tests--build)

**Live Console:** [https://payrecover-ai-uee5.onrender.com](https://payrecover-ai-uee5.onrender.com) · **API:** [https://payrecover-ai-api.onrender.com/health](https://payrecover-ai-api.onrender.com/health)

**PayRecover AI** is a bounded revenue-recovery operations console built for **Razorpay AI Buildathon — Track 03**. Instead of wrapping a generic chatbot around payment errors, it implements a deterministic **Detect → Diagnose → Guardrail → Execute → Review → Audit** workflow over failed payments, abandoned checkouts, and overdue invoices.

![PayRecover AI Operations Console](docs/images/dashboard-overview.png)

## Why This Solves a Real-World Problem

Online merchants lose substantial revenue to transient bank timeouts, gateway drops, insufficient funds, failed subscription mandates, and abandoned checkouts. Manual follow-up is slow, while blind automated retries trigger duplicate charges, upset opted-out customers, or exceed retry limits.

**PayRecover AI** separates **recommendation** from **execution**:
- An **LLM + RAG engine** retrieves relevant payment-recovery playbooks (11 curated compliance, risk, and rail docs) plus real historical recovery stats from MongoDB, and injects them into OpenAI (`gpt-4.1-mini` / `text-embedding-3-small`) — with a zero-key **TF-IDF hybrid fallback** so it runs 100% locally without API keys.
- A deterministic **policy & guardrail engine** evaluates **8 explicit rules** before any action can run.
- High-value, max-retry, and low-confidence cases are routed to a **Human Review Queue**, where ops reviewers approve retries, send payment links, or stop outreach with an audited note.
- Every event is recorded in an **immutable audit trail** attributed to `AI`, `POLICY_ENGINE`, `SYSTEM`, or `USER`.

```mermaid
flowchart LR
  E[Payment / Checkout Events] --> D[Risk Detector]
  D --> AI[AI / Fallback Diagnosis + Smart Strategy]
  AI --> Z[Zod Schema Validation]
  Z --> P{8-Rule Policy Engine}
  P -->|Approved| X[Atomic Lock + Idempotent Executor]
  P -->|Blocked| H[Human Review Queue or Stop]
  H -->|Ops Override| X
  X --> M[Metrics & Immutable Audit Log]
```

## Key Features

### Operations Console (Multi-View Workspace)
- **Overview** — Live recovery progress banner, KPI strip, stacked **Revenue by Failure Reason** chart, unique-transaction **Recovery Funnel**, **Action Distribution** chart with payment-rail breakdown, and **Deterministic Guardrails** summary.
- **Recovery Cases** — Full searchable, filterable (status, recovery state, payment rail, demo cases), sortable, paginated ledger of all transactions with **CSV export** and quick run actions.
- **Human Review Queue** — Dedicated ops workflow to resolve `ESCALATE_TO_HUMAN` cases (Approve retry, Send payment link, or Stop) with optional operator notes audited under actor `USER`.
- **Audit & Policy** — Global immutable audit log explorer filterable by actor (`AI`, `POLICY_ENGINE`, `SYSTEM`, `USER`) and transaction ID, paired with live active policy threshold specs.
- **Live Event Simulator** — Ingest synthetic failed/abandoned/overdue payments with one-click presets and watch the live pipeline trace execute step by step.
- **Slide-over Case File Drawer** — Displays customer history, smart recovery channel & window, **8-rule pass/fail guardrail checklist**, decision history, executed actions, and vertical audit timeline.

### Safety & Guardrails
| Rule | Protection |
| --- | --- |
| `ALREADY_RECOVERED` | Stops duplicate recovery on settled payments |
| `CUSTOMER_OPTED_OUT` | Respects customer consent immediately |
| `RECOVERY_WINDOW_EXPIRED` | Blocks outreach after configured expiry window |
| `DUPLICATE_ACTION_PREVENTED` | Atomic `actionInFlight` lock + `txnId:action:attempt` idempotency key |
| `HIGH_VALUE_REQUIRES_HUMAN` | Escalates amounts `>= ₹10,000` (configurable) to human ops |
| `LOW_CONFIDENCE_ESCALATION` | Escalates AI recommendations below `0.65` confidence |
| `MAX_RETRIES_REACHED` | Hard cap at `2` auto-retries (configurable) |
| `PAYMENT_NOT_RETRY_ELIGIBLE` | Redirects non-retryable abandoned/overdue payments to payment links |

## Quick Start

Prerequisites: **Node.js 20+**, **pnpm**, and **MongoDB 7+** running locally.

```bash
copy .env.example server\.env
pnpm install
pnpm seed
pnpm dev
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:4000`
- **Health check:** `GET /health`

> No real payments, card data, or Razorpay credentials are required. Without `OPENAI_API_KEY`, the app runs cleanly in clearly labeled **Deterministic Fallback** mode.

## Environment Variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/payrecover_ai` |
| `PORT` | Backend API port | `4000` |
| `CLIENT_ORIGIN` | Allowed frontend origin | `http://localhost:5173` |
| `OPENAI_API_KEY` | Optional OpenAI key for live LLM diagnosis | unset |
| `OPENAI_MODEL` | Structured JSON-capable model | `gpt-4.1-mini` |
| `MAX_RETRIES` | Hard auto-retry cap | `2` |
| `HIGH_VALUE_THRESHOLD` | Human escalation threshold (INR) | `10000` |
| `AI_CONFIDENCE_THRESHOLD` | Minimum confidence for auto-execution | `0.65` |

## Flagship Demo Cases

Run `pnpm seed` (or click **Reset demo** in the console) to load 110 synthetic INR transactions including 6 deterministic demo cases:

- `TXN_DEMO_RETRY_SUCCESS` — Bank timeout → approved retry → recovered ₹4,250
- `TXN_DEMO_POLICY_BLOCK` — Already retried 2× → `MAX_RETRIES_REACHED` → escalated
- `TXN_DEMO_HIGH_VALUE` — ₹24,500 gateway timeout → `HIGH_VALUE_REQUIRES_HUMAN` → Human Review Queue
- `TXN_DEMO_AI_FALLBACK` — Insufficient funds → suggests alternate payment rail in `FALLBACK` mode
- `TXN_DEMO_OPTED_OUT` — Customer opted out → `CUSTOMER_OPTED_OUT` → stopped safely
- `TXN_DEMO_EXPIRED` — Past recovery window → `RECOVERY_WINDOW_EXPIRED` → stopped safely

## API Endpoints

- `GET /health` — Service, database, and active AI mode status
- `GET /api/config` — Active deterministic policy thresholds
- `GET /api/dashboard/summary` & `GET /api/metrics` — Aggregated KPIs, failure-reason & payment-method breakdowns, guardrail counts, unique-transaction funnel
- `GET /api/transactions` — Filterable & sortable list (`status`, `recoveryStatus`, `paymentMethod`, `search`, `demoOnly`, `sort`, `order`, `limit`)
- `GET /api/transactions/:id` — Full case file (transaction, decisions, actions, audit trail)
- `POST /api/transactions/simulate` — Ingest a synthetic payment event and optionally run the recovery pipeline
- `POST /api/recovery/analyze/:transactionId` — Run diagnosis & smart strategy only
- `POST /api/recovery/process/:transactionId` (alias: `/execute/:transactionId`) — Run atomic, policy-checked recovery
- `POST /api/recovery/process-batch` — Process all eligible unrecovered transactions
- `POST /api/recovery/review/:transactionId` — Resolve escalated cases as actor `USER`
- `GET /api/rag/playbooks` — List all 11 curated recovery playbooks and active retrieval mode
- `POST /api/rag/query` — Run a live RAG retrieval query against playbooks and historical outcomes
- `GET /api/audit` & `GET /api/audit/:transactionId` — Global and per-transaction audit trail
- `POST /api/seed` — Reset and re-seed the 110-record synthetic dataset

## Tests & Build

```bash
pnpm test
pnpm build
```

The backend Node test suite (`server/test/`) includes **25 unit tests** covering Zod decision schema validation, fallback rules, smart recovery strategy, TF-IDF RAG retrieval & cosine similarity, all 8 policy guardrails, and deterministic simulator outcomes.

## Project Structure

```text
payrecover-ai/
├── client/src/
│   ├── components/
│   │   ├── AuditView.jsx        # Global audit trail, policy specs & RAG KB search
│   │   ├── CaseDrawer.jsx       # Case file, RAG citations & 8-rule checklist
│   │   ├── CasesView.jsx        # Search, filter, sort, pagination, CSV export
│   │   ├── Icons.jsx            # Brand mark & status pills
│   │   ├── OverviewView.jsx     # Executive KPIs, Recharts & funnel
│   │   ├── ReviewQueueView.jsx  # Human-in-the-loop escalation queue
│   │   ├── SimulatorView.jsx    # Live payment event simulator & trace
│   │   └── Toast.jsx            # Notifications
│   ├── lib/                     # API client & INR/CSV helpers
│   ├── App.jsx                  # Workspace shell & state
│   └── styles.css               # Design tokens & responsive layout
└── server/
    ├── src/data/                # recoveryPlaybooks.js (11 curated playbooks)
    ├── src/models/              # Transaction, RecoveryDecision, RecoveryAction, AuditLog
    ├── src/services/            # aiService, ragService, policyEngine, recoveryService, metricsService, paymentSimulator, auditService
    ├── src/routes/api.js        # Validated REST API routes
    ├── src/seed/seed.js         # 110 synthetic INR records + 6 demo cases
    └── test/                    # 25 unit tests (node --test)
```

## Limitations & Production Roadmap

This project uses synthetic INR records and a deterministic simulator for safe evaluation. Moving to production would integrate Razorpay webhooks/test APIs, persistent job queues (BullMQ) for scheduled retries, RBAC authentication, encrypted audit retention, customer consent webhooks, and real WhatsApp/SMS/Email delivery providers.
