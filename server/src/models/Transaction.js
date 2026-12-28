import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    transactionId: { type: String, unique: true, index: true },
    customerId: { type: String, index: true },
    customerName: String,
    customerEmail: String,
    merchantOrderId: String,
    amount: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: ["FAILED", "ABANDONED", "OVERDUE", "RECOVERED", "PENDING"],
      index: true,
    },
    paymentMethod: { type: String, index: true },
    failureReason: { type: String, index: true },
    retryCount: { type: Number, default: 0 },
    riskLevel: { type: String, default: "MEDIUM" },
    recoveryStatus: { type: String, default: "PENDING", index: true },
    recoveredAmount: { type: Number, default: 0 },
    recommendedChannel: String,
    optimalRetryWindow: String,
    estimatedRecoveryProbability: Number,
    createdAt: Date,
    lastAttemptAt: Date,
    customerHistory: {
      previousSuccessfulPayments: Number,
      previousMethods: [String],
      optedOut: Boolean,
    },
    subscriptionStatus: String,
    scenario: { type: String, index: true },
    recoveryWindowEndsAt: Date,
    actionInFlight: { type: Boolean, default: false },
    humanReviewNote: String,
    reviewedBy: String,
    reviewedAt: Date,
  },
  { timestamps: true },
);

schema.index({ status: 1, recoveryStatus: 1, createdAt: 1 });
schema.index({ failureReason: 1, paymentMethod: 1 });

export const Transaction = mongoose.model("Transaction", schema);
