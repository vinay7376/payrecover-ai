import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    transactionId: { type: String, unique: true, index: true },
    customerId: String,
    amount: Number,
    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: ["FAILED", "ABANDONED", "OVERDUE", "RECOVERED", "PENDING"],
      index: true,
    },
    paymentMethod: String,
    failureReason: String,
    retryCount: { type: Number, default: 0 },
    riskLevel: { type: String, default: "MEDIUM" },
    recoveryStatus: { type: String, default: "PENDING" },
    recoveredAmount: { type: Number, default: 0 },
    createdAt: Date,
    lastAttemptAt: Date,
    customerHistory: {
      previousSuccessfulPayments: Number,
      previousMethods: [String],
      optedOut: Boolean,
    },
    subscriptionStatus: String,
    scenario: String,
    recoveryWindowEndsAt: Date,
    actionInFlight: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export const Transaction = mongoose.model("Transaction", schema);
