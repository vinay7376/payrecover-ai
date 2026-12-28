import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    transactionId: { type: String, index: true },
    event: { type: String, index: true },
    actor: {
      type: String,
      enum: ["AI", "SYSTEM", "POLICY_ENGINE", "USER"],
      index: true,
    },
    details: mongoose.Schema.Types.Mixed,
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false },
);

schema.index({ transactionId: 1, timestamp: 1 });
schema.index({ actor: 1, timestamp: -1 });

export const AuditLog = mongoose.model("AuditLog", schema);
