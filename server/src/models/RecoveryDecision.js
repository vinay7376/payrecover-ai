import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    transactionId: String,
    diagnosis: String,
    recommendedAction: String,
    confidence: Number,
    reason: String,
    riskLevel: String,
    source: { type: String, enum: ["AI", "FALLBACK"], default: "FALLBACK" },
    policyDecision: String,
    policyReason: String,
  },
  { timestamps: true },
);
export const RecoveryDecision = mongoose.model("RecoveryDecision", schema);
