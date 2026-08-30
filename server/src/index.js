import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { api } from "./routes/api.js";
const app = express();
app.use(cors({ origin: env.clientOrigin }));
app.use(express.json());
app.get("/health", (_q, res) => res.json({ ok: true }));
app.use("/api", api);
app.use((e, _q, res, _n) =>
  res.status(400).json({ error: e.message || "Unexpected error" }),
);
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
