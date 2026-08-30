import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    transactionId: String,
    action: String,
    status: String,
    attemptNumber: Number,
    result: String,
    amountRecovered: { type: Number, default: 0 },
    idempotencyKey: { type: String, unique: true },
    executedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
export const RecoveryAction = mongoose.model("RecoveryAction", schema);
