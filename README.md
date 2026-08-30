# PayRecover AI

PayRecover AI is a demo-ready revenue-recovery agent for Razorpay AI Buildathon Track 03. It turns failed payments, abandoned checkouts, and overdue invoices into a bounded recovery workflow—not a chatbot.

## Problem and solution

Payment failures leak revenue, while manual follow-up is slow and inconsistent. PayRecover implements **Detect → Diagnose → Decide → Execute → Measure → Audit** across a realistic batch of 110 synthetic INR transactions.

```mermaid
flowchart TD
  E[Payment / checkout events] --> D[Revenue risk detector]
  D --> AI[AI diagnosis engine]
  AI --> R[Structured recommendation]
  R --> P[Policy / guardrail engine]
  P --> O[Recovery orchestrator]
  O --> A[Payment provider adapter / deterministic simulator]
  A --> M[Metrics and immutable audit log]
  M --> UI[React operations dashboard]
```

```mermaid
flowchart LR
  A[AI or fallback decision] --> V[Zod schema validation]
  V --> G{Guardrails}
  G -->|Approved| X[Execute safe action]
  G -->|Blocked| H[Escalate or stop]
  X --> L[Audit every outcome]
  H --> L
```

## Dashboard preview

The dashboard shows batch-wide revenue metrics, the recovery funnel, action distribution, and safety controls.

![PayRecover AI dashboard overview](docs/images/dashboard-overview.png)

The recovery-case table makes it easy to inspect recovery status and open an individual transaction's decision and audit timeline.

![PayRecover AI recovery cases](docs/images/recovery-cases.png)

## Safety & guardrails

The AI only recommends an action and explanation. It cannot access payment execution directly. The deterministic policy engine enforces retry limits, expiry, opt-out, transaction recovery state, high-value escalation, confidence thresholds and duplicate-action prevention. Every decision and blocked action is logged.

Supported actions: `RETRY_PAYMENT`, `SEND_PAYMENT_LINK`, `SEND_REMINDER`, `ALTERNATE_PAYMENT_METHOD`, `ESCALATE_TO_HUMAN`, and `STOP`.

Idempotency uses `transactionId:action:attemptNumber`; duplicate submissions do not initiate another recovery.

## Quick start

Prerequisites: Node.js 20+ with pnpm and a local MongoDB 7+ service.

```bash
copy .env.example server\.env
pnpm install
pnpm seed
pnpm dev
```

Open `http://localhost:5173`. The backend is at `http://localhost:4000`; `GET /health` confirms connectivity.

Ensure the local MongoDB service is running, then set `MONGODB_URI` in `server/.env` if it differs from the default. No real payments, Razorpay credentials, or card data are used.

## Environment variables

| Variable                  | Purpose                       | Default                                   |
| ------------------------- | ----------------------------- | ----------------------------------------- |
| `MONGODB_URI`             | Mongo connection              | `mongodb://127.0.0.1:27017/payrecover_ai` |
| `PORT`                    | API port                      | `4000`                                    |
| `OPENAI_API_KEY`          | Optional real AI provider key | unset                                     |
| `OPENAI_MODEL`            | OpenAI JSON-capable model     | `gpt-4.1-mini`                            |
| `MAX_RETRIES`             | Retry hard limit              | `2`                                       |
| `HIGH_VALUE_THRESHOLD`    | Human review threshold (INR)  | `10000`                                   |
| `AI_CONFIDENCE_THRESHOLD` | Minimum permitted confidence  | `0.65`                                    |

With `OPENAI_API_KEY`, the system calls OpenAI and validates the strict JSON with Zod. Without it, a clearly marked deterministic fallback decision engine is used so the demo remains runnable. Invalid/timeout AI output falls back safely and is audited.

## Dataset, execution and metrics

`pnpm seed` creates 110 deterministic records spanning temporary bank and gateway failures, insufficient funds, payment-method errors, abandonment, subscriptions, overdue invoices, repeated failures, recovered transactions and high-value payments.

The dashboard’s amounts are computed from MongoDB transaction/action data. Revenue at risk is the sum of original amounts in the seeded recovery population. Recovered revenue is `sum(transaction.recoveredAmount)`. Recovery amount percentage is recovered revenue / revenue at risk; recovery rate is recovered transactions / total transactions.

Use **Process eligible batch** to process all eligible records. The recovery simulator deliberately returns deterministic `SUCCESS`, `RETRY_FAILED`, and `SENT`/`ESCALATED` results and can later be swapped for a Razorpay test-mode adapter.

## API

- `GET /api/dashboard/summary`, `GET /api/metrics`
- `GET /api/transactions`, `GET /api/transactions/:id`
- `POST /api/recovery/analyze/:transactionId`
- `POST /api/recovery/process/:transactionId` (also `/execute/:transactionId`)
- `POST /api/recovery/process-batch`
- `GET /api/recovery/actions`, `GET /api/recovery/decisions`, `GET /api/audit/:transactionId`
- `POST /api/seed`

## Tests

```bash
pnpm test
```

The Node test suite contains 12 focused tests for retry authorization, retry limits, high-value and low-confidence escalation, duplicate protection, opt-out stop, structured AI validation, invalid/unsupported decisions and deterministic simulator outcomes.

## Five-minute demo

1. Run seed and start the app. Explain the risk/recovered cards begin from actual stored data.
2. Click **Process eligible batch**. Show metrics and the action/funnel distribution change from real records.
3. Open `TXN_DEMO_RETRY_SUCCESS`: bank timeout → fallback/AI diagnosis → approved retry → deterministic success → recovered amount and audit trail.
4. Open `TXN_DEMO_POLICY_BLOCK`: AI recommends retry but retry count is already 2 → `MAX_RETRIES_REACHED` → policy blocks it → final action escalates to a human.
5. Open `TXN_DEMO_HIGH_VALUE`: risk is high-value and is routed to human review.
6. Open `TXN_DEMO_AI_FALLBACK`: with no API key it visibly records `FALLBACK` source, proving safe degraded behavior rather than fake AI.

## Architecture and limitations

Business rules live in services, not controllers: `aiService`, `policyEngine`, `recoveryService`, `paymentSimulator`, `metricsService`, and `auditService`. Mongoose models capture Transaction, RecoveryDecision, RecoveryAction, and AuditLog.

This hackathon build uses synthetic data and a deterministic payment simulator; it does not send customer messages or call real Razorpay APIs. Production work would add Razorpay webhooks/test APIs, queue workers, RBAC, encrypted audit retention, customer consent integration, message providers, and model evaluation/monitoring.
