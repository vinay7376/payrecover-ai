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

const citationSchema = new mongoose.Schema(
  {
    id: String,
    title: String,
    category: String,
    recommendedAction: String,
    score: Number,
    snippet: String,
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
    ragMode: { type: String, default: "TF_IDF_HYBRID" },
    citations: { type: [citationSchema], default: [] },
    similarCases: {
      similarCount: { type: Number, default: 0 },
      recoveredCount: { type: Number, default: 0 },
      recoveryRate: { type: Number, default: 0 },
      sampleIds: { type: [String], default: [] },
    },
    policyDecision: String,
    policyReason: String,
    policyChecks: { type: [policyCheckSchema], default: [] },
  },
  { timestamps: true },
);

schema.index({ transactionId: 1, createdAt: -1 });

export const RecoveryDecision = mongoose.model("RecoveryDecision", schema);
