import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    transactionId: { type: String, index: true },
    requestedAction: String,
    action: String,
    status: String,
    attemptNumber: Number,
    result: String,
    amountRecovered: { type: Number, default: 0 },
    executedBy: { type: String, enum: ["SYSTEM", "USER"], default: "SYSTEM" },
    note: String,
    idempotencyKey: { type: String, unique: true },
    executedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

schema.index({ transactionId: 1, executedAt: -1 });

export const RecoveryAction = mongoose.model("RecoveryAction", schema);
