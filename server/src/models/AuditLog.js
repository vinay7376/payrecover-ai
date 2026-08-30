import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    transactionId: String,
    event: String,
    actor: { type: String, enum: ["AI", "SYSTEM", "POLICY_ENGINE", "USER"] },
    details: mongoose.Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: false },
);
export const AuditLog = mongoose.model("AuditLog", schema);
