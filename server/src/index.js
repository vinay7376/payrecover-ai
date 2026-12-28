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
  const readyState = mongoose.connection.readyState;
  const dbReady = readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    ok: dbReady,
    service: "payrecover-api",
    database: dbReady ? "connected" : "disconnected",
    aiMode: env.openaiKey ? "OPENAI" : "FALLBACK",
    model: env.openaiKey ? env.openaiModel : "deterministic-policy-v2",
    ragMode: env.openaiKey ? "OPENAI_EMBEDDINGS" : "TF_IDF_HYBRID",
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

mongoose.connection.on("error", (err) => {
  console.error("MongoDB runtime error:", err.message);
});

let server;

mongoose
  .connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 })
  .then(() => {
    server = app.listen(env.port, () =>
      console.log(`PayRecover API http://localhost:${env.port}`),
    );
  })
  .catch((e) => {
    console.error("MongoDB connection failed:", e.message);
    process.exit(1);
  });

async function shutdown(signal) {
  console.log(`Received ${signal}. Closing server and MongoDB connection...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
