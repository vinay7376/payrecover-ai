import "dotenv/config.js";
export const env = {
  port: Number(process.env.PORT || 4000),
  mongoUri:
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/payrecover_ai",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  maxRetries: Number(process.env.MAX_RETRIES || 2),
  highValueThreshold: Number(process.env.HIGH_VALUE_THRESHOLD || 10000),
  minConfidence: Number(process.env.AI_CONFIDENCE_THRESHOLD || 0.65),
  openaiKey: process.env.OPENAI_API_KEY,
  openaiModel: process.env.OPENAI_MODEL || "gpt-4.1-mini",
};
