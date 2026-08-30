import { AuditLog } from "../models/AuditLog.js";
export const audit = (transactionId, event, actor, details = {}) =>
  AuditLog.create({ transactionId, event, actor, details });
