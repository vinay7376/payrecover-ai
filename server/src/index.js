import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { api } from "./routes/api.js";

const app = express();
const allowedOrigins = new Set([
  env.clientOrigin,
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.has(origin)) return cb(null, true);
      return cb(new Error("Origin not allowed by CORS"));
    },
  }),
);
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    ok: dbReady,
    service: "payrecover-api",
    aiMode: env.openaiKey ? "OPENAI" : "FALLBACK",
    model: env.openaiKey ? env.openaiModel : "deterministic-policy-v2",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", api);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use((err, _req, res, _next) => {
  const status = err.status || (err.name === "ZodError" ? 400 : 500);
  const payload = {
    error: err.message || "Unexpected server error",
  };
  if (err.name === "ZodError") {
    payload.error = "Invalid request payload";
    payload.details = err.issues?.map((i) => ({
      path: i.path.join("."),
      message: i.message,
    }));
  }
  res.status(status).json(payload);
});

mongoose
  .connect(env.mongoUri)
  .then(() =>
    app.listen(env.port, () =>
      console.log(`PayRecover API http://localhost:${env.port}`),
    ),
  )
  .catch((e) => {
    console.error("MongoDB connection failed:", e.message);
    process.exit(1);
  });
