import path from "node:path";
import dotenv from "dotenv";

if (process.env.VERCEL !== "1") {
  dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
}

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { prisma } from "@payalerp/database";
import { authRouter } from "./routes/auth";
import { dashboardRouter } from "./routes/dashboard";
import { catalogRouter } from "./routes/catalog";
import { inventoryRouter } from "./routes/inventory";
import { posRouter } from "./routes/pos";
import { erpRouter } from "./routes/erp";
import { integrationsRouter } from "./routes/integrations";

const app = express();
const port = Number(process.env.API_PORT || 4000);
const webOrigin = process.env.WEB_ORIGIN || "http://localhost:5173";

app.use(helmet());
app.use(
  cors({
    origin: process.env.VERCEL === "1" ? true : webOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(morgan("dev"));

app.get("/", (_req, res) => {
  res.json({
    service: "PayalERP Management API",
    status: "running",
    frontendUrl: webOrigin,
    healthCheck: "/api/v1/health",
  });
});

app.get("/api/v1/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: "ok",
      service: "payalerp-api",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: "degraded",
      service: "payalerp-api",
      database: "disconnected",
      error: err instanceof Error ? err.message : "Database unreachable",
    });
  }
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/dashboard", dashboardRouter);
app.use("/api/v1/catalog", catalogRouter);
app.use("/api/v1/inventory", inventoryRouter);
app.use("/api/v1", posRouter);
app.use("/api/v1/erp", erpRouter);
app.use("/api/v1/integrations", integrationsRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled API error:", err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Rejection:", reason);
});

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`🚀 PayalERP API running at http://localhost:${port}`);
  });
}

export default app;
