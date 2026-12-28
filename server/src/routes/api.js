import { Router } from "express";
import { z } from "zod";
import { Transaction } from "../models/Transaction.js";
import { RecoveryDecision } from "../models/RecoveryDecision.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
import { AuditLog } from "../models/AuditLog.js";
import { metrics } from "../services/metricsService.js";
import {
  analyze,
  process as processTxn,
  processBatch,
  reviewEscalation,
} from "../services/recoveryService.js";
import { getActivePolicyConfig } from "../services/policyEngine.js";
import { listPlaybooks, retrieveContext } from "../services/ragService.js";
import { audit } from "../services/auditService.js";
import { seed } from "../seed/seed.js";

export const api = Router();

const simulateEventSchema = z.object({
  customerName: z.string().min(2).max(80).default("Aarav Mehta"),
  customerId: z.string().min(2).max(40).optional(),
  amount: z.number().positive().max(10000000),
  status: z.enum(["FAILED", "ABANDONED", "OVERDUE", "PENDING"]).default("FAILED"),
  paymentMethod: z.enum(["UPI", "CARD", "NETBANKING"]).default("UPI"),
  failureReason: z
    .enum([
      "bank_timeout",
      "gateway_timeout",
      "temporary_bank_failure",
      "insufficient_funds",
      "payment_method_failure",
      "checkout_abandoned",
      "invoice_overdue",
      "subscription_charge_failed",
    ])
    .default("bank_timeout"),
  retryCount: z.number().int().min(0).max(5).default(0),
  optedOut: z.boolean().default(false),
  expired: z.boolean().default(false),
  autoProcess: z.boolean().default(true),
});

const reviewSchema = z.object({
  resolution: z.enum(["APPROVE_RETRY", "SEND_PAYMENT_LINK", "STOP"]),
  note: z.string().max(400).optional().default(""),
  reviewer: z.string().min(2).max(80).optional().default("Ops Reviewer"),
});

api.get("/config", (_req, res) => {
  res.json(getActivePolicyConfig());
});

api.get("/rag/playbooks", (_req, res) => {
  res.json({
    mode: getActivePolicyConfig().aiMode === "OPENAI" ? "OPENAI_EMBEDDINGS" : "TF_IDF_HYBRID",
    playbooks: listPlaybooks(),
  });
});

api.post("/rag/query", async (req, res, next) => {
  try {
    const querySchema = z.object({
      query: z.string().min(2).max(240),
      failureReason: z.string().optional(),
      paymentMethod: z.string().optional(),
      topK: z.number().int().min(1).max(6).optional().default(3),
    });
    const body = querySchema.parse(req.body);
    const context = await retrieveContext(
      {
        transactionId: "QUERY_ONLY",
        failureReason: body.failureReason || "",
        paymentMethod: body.paymentMethod || "",
        scenario: body.query,
        amount: 0,
        retryCount: 0,
      },
      { topK: body.topK, includeSimilar: Boolean(body.failureReason) },
    );
    res.json(context);
  } catch (e) {
    next(e);
  }
});

api.get("/dashboard/summary", async (_req, res, next) => {
  try {
    res.json(await metrics());
  } catch (e) {
    next(e);
  }
});

api.get("/metrics", async (_req, res, next) => {
  try {
    res.json(await metrics());
  } catch (e) {
    next(e);
  }
});

api.get("/transactions", async (req, res, next) => {
  try {
    const {
      status,
      recoveryStatus,
      paymentMethod,
      scenario,
      search,
      demoOnly,
      sort = "createdAt",
      order = "desc",
      limit = 200,
    } = req.query;

    const filter = {};
    if (status && status !== "ALL") filter.status = status;
    if (recoveryStatus && recoveryStatus !== "ALL") {
      filter.recoveryStatus = recoveryStatus;
    }
    if (paymentMethod && paymentMethod !== "ALL") {
      filter.paymentMethod = paymentMethod;
    }
    if (scenario && scenario !== "ALL") filter.scenario = scenario;
    if (demoOnly === "true") {
      filter.transactionId = { $regex: "^TXN_DEMO_" };
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { transactionId: { $regex: q, $options: "i" } },
        { customerId: { $regex: q, $options: "i" } },
        { customerName: { $regex: q, $options: "i" } },
        { failureReason: { $regex: q, $options: "i" } },
      ];
    }

    const allowedSort = new Set(["createdAt", "amount", "retryCount"]);
    const sortField = allowedSort.has(sort) ? sort : "createdAt";
    const sortDir = order === "asc" ? 1 : -1;
    const boundedLimit = Math.min(Math.max(Number(limit) || 200, 1), 500);

    const rows = await Transaction.find(filter)
      .sort({ [sortField]: sortDir })
      .limit(boundedLimit)
      .lean();
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

api.get("/transactions/:id", async (req, res, next) => {
  try {
    const t = await Transaction.findOne({ transactionId: req.params.id }).lean();
    if (!t) return res.status(404).json({ error: "Transaction not found" });
    const [decisions, actions, auditLogs] = await Promise.all([
      RecoveryDecision.find({ transactionId: t.transactionId })
        .sort({ createdAt: -1 })
        .lean(),
      RecoveryAction.find({ transactionId: t.transactionId })
        .sort({ executedAt: -1 })
        .lean(),
      AuditLog.find({ transactionId: t.transactionId })
        .sort({ timestamp: 1 })
        .lean(),
    ]);
    res.json({ transaction: t, decisions, actions, audit: auditLogs });
  } catch (e) {
    next(e);
  }
});

api.post("/transactions/simulate", async (req, res, next) => {
  try {
    const body = simulateEventSchema.parse(req.body);
    const suffix = String(Date.now()).slice(-6);
    const transactionId = `TXN_LIVE_${suffix}`;
    const customerId = body.customerId || `CUS_LIVE_${suffix.slice(-4)}`;

    let scenario = "gateway_timeout";
    if (body.optedOut) scenario = "opted_out";
    else if (body.expired) scenario = "window_expired";
    else if (body.amount >= getActivePolicyConfig().highValueThreshold) {
      scenario = "high_value";
    } else if (body.retryCount >= getActivePolicyConfig().maxRetries) {
      scenario = "repeated_failure";
    } else if (body.failureReason === "bank_timeout") {
      scenario = "retry_success";
    } else if (body.status === "ABANDONED") {
      scenario = "abandoned";
    } else if (body.status === "OVERDUE") {
      scenario = "overdue";
    } else if (body.failureReason === "insufficient_funds") {
      scenario = "insufficient_funds";
    }

    const txn = await Transaction.create({
      transactionId,
      customerId,
      customerName: body.customerName,
      customerEmail: `${body.customerName.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@example.in`,
      merchantOrderId: `ORD_${suffix}`,
      amount: body.amount,
      currency: "INR",
      status: body.status,
      paymentMethod: body.paymentMethod,
      failureReason: body.failureReason,
      retryCount: body.retryCount,
      riskLevel: body.amount >= 10000 ? "HIGH" : "MEDIUM",
      recoveryStatus: "PENDING",
      recoveredAmount: 0,
      createdAt: new Date(),
      lastAttemptAt: new Date(),
      customerHistory: {
        previousSuccessfulPayments: 3,
        previousMethods: ["UPI", "CARD"],
        optedOut: body.optedOut,
      },
      subscriptionStatus:
        body.failureReason === "subscription_charge_failed"
          ? "PAST_DUE"
          : "NONE",
      scenario,
      recoveryWindowEndsAt: new Date(
        Date.now() + (body.expired ? -86400000 : 86400000),
      ),
    });

    await audit(transactionId, "PAYMENT_EVENT_INGESTED", "SYSTEM", {
      amount: txn.amount,
      status: txn.status,
      paymentMethod: txn.paymentMethod,
      failureReason: txn.failureReason,
      optedOut: body.optedOut,
      expired: body.expired,
    });

    const outcome = body.autoProcess ? await processTxn(transactionId) : null;
    res.status(201).json({ transaction: txn, outcome });
  } catch (e) {
    next(e);
  }
});

api.post("/recovery/analyze/:transactionId", async (req, res, next) => {
  try {
    res.json(await analyze(req.params.transactionId));
  } catch (e) {
    next(e);
  }
});

api.post("/recovery/execute/:transactionId", async (req, res, next) => {
  try {
    res.json(await processTxn(req.params.transactionId));
  } catch (e) {
    next(e);
  }
});

api.post("/recovery/process/:transactionId", async (req, res, next) => {
  try {
    res.json(await processTxn(req.params.transactionId));
  } catch (e) {
    next(e);
  }
});

api.post("/recovery/review/:transactionId", async (req, res, next) => {
  try {
    const body = reviewSchema.parse(req.body);
    res.json(await reviewEscalation(req.params.transactionId, body));
  } catch (e) {
    next(e);
  }
});

api.post("/recovery/process-batch", async (_req, res, next) => {
  try {
    res.json(await processBatch());
  } catch (e) {
    next(e);
  }
});

api.get("/recovery/actions", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    res.json(
      await RecoveryAction.find().sort({ executedAt: -1 }).limit(limit).lean(),
    );
  } catch (e) {
    next(e);
  }
});

api.get("/recovery/decisions", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    res.json(
      await RecoveryDecision.find().sort({ createdAt: -1 }).limit(limit).lean(),
    );
  } catch (e) {
    next(e);
  }
});

api.get("/audit", async (req, res, next) => {
  try {
    const { actor, event, search, limit = 150 } = req.query;
    const filter = {};
    if (actor && actor !== "ALL") filter.actor = actor;
    if (event && event !== "ALL") filter.event = event;
    if (search && String(search).trim()) {
      const q = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.transactionId = { $regex: q, $options: "i" };
    }
    const bounded = Math.min(Math.max(Number(limit) || 150, 1), 500);
    res.json(
      await AuditLog.find(filter)
        .sort({ timestamp: -1 })
        .limit(bounded)
        .lean(),
    );
  } catch (e) {
    next(e);
  }
});

api.get("/audit/:transactionId", async (req, res, next) => {
  try {
    res.json(
      await AuditLog.find({ transactionId: req.params.transactionId })
        .sort({ timestamp: -1 })
        .lean(),
    );
  } catch (e) {
    next(e);
  }
});

api.post("/seed", async (_req, res, next) => {
  try {
    res.json(await seed());
  } catch (e) {
    next(e);
  }
});
