import mongoose from "mongoose";

const policyCheckSchema = new mongoose.Schema(
  {
    rule: String,
    label: String,
    passed: Boolean,
    detail: String,
  },
  { _id: false },
);

const schema = new mongoose.Schema(
  {
    transactionId: { type: String, index: true },
    diagnosis: String,
    recommendedAction: String,
    finalAction: String,
    confidence: Number,
    reason: String,
    riskLevel: String,
    recommendedChannel: String,
    optimalRetryWindow: String,
    estimatedRecoveryProbability: Number,
    source: { type: String, enum: ["AI", "FALLBACK"], default: "FALLBACK" },
    policyDecision: String,
    policyReason: String,
    policyChecks: { type: [policyCheckSchema], default: [] },
  },
  { timestamps: true },
);

export const RecoveryDecision = mongoose.model("RecoveryDecision", schema);
