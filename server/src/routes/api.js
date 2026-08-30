import { Router } from "express";
import { Transaction } from "../models/Transaction.js";
import { RecoveryAction } from "../models/RecoveryAction.js";
import { AuditLog } from "../models/AuditLog.js";
import { metrics } from "../services/metricsService.js";
import { analyze, process, processBatch } from "../services/recoveryService.js";
import { seed } from "../seed/seed.js";
export const api = Router();
api.get("/dashboard/summary", async (_q, res) => res.json(await metrics()));
api.get("/metrics", async (_q, res) => res.json(await metrics()));
api.get("/transactions", async (req, res) =>
  res.json(
    await Transaction.find()
      .sort({ createdAt: -1 })
      .limit(Number(req.query.limit || 200)),
  ),
);
api.get("/transactions/:id", async (req, res) => {
  const t = await Transaction.findOne({ transactionId: req.params.id });
  if (!t) return res.status(404).json({ error: "Not found" });
  const [decisions, actions, audit] = await Promise.all([
    import("../models/RecoveryDecision.js").then(({ RecoveryDecision }) =>
      RecoveryDecision.find({ transactionId: t.transactionId }),
    ),
    RecoveryAction.find({ transactionId: t.transactionId }),
    AuditLog.find({ transactionId: t.transactionId }).sort({ timestamp: 1 }),
  ]);
  res.json({ transaction: t, decisions, actions, audit });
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
    res.json(await process(req.params.transactionId));
  } catch (e) {
    next(e);
  }
});
api.post("/recovery/process/:transactionId", async (req, res, next) => {
  try {
    res.json(await process(req.params.transactionId));
  } catch (e) {
    next(e);
  }
});
api.post("/recovery/process-batch", async (_q, res, next) => {
  try {
    res.json(await processBatch());
  } catch (e) {
    next(e);
  }
});
api.get("/recovery/actions", async (_q, res) =>
  res.json(await RecoveryAction.find().sort({ executedAt: -1 }).limit(200)),
);
api.get("/recovery/decisions", async (_q, res) => {
  const { RecoveryDecision } = await import("../models/RecoveryDecision.js");
  res.json(await RecoveryDecision.find().sort({ createdAt: -1 }).limit(50));
});
api.get("/audit/:transactionId", async (req, res) =>
  res.json(
    await AuditLog.find({ transactionId: req.params.transactionId }).sort({
      timestamp: -1,
    }),
  ),
);
api.post("/seed", async (_q, res, next) => {
  try {
    res.json(await seed());
  } catch (e) {
    next(e);
  }
});
