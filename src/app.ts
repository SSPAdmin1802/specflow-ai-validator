import express from "express";
import swaggerUi from "swagger-ui-express";
import { pool } from "./db/pool";
import { workflowsRouter } from "./routes/workflows.routes";
import { openApiSpec } from "./docs/openapi";

export const app = express();
app.use(express.json());

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ service: "specflow-ai-validator", status: "ok", db: "connected" });
  } catch {
    res.status(503).json({ service: "specflow-ai-validator", status: "error", db: "disconnected" });
  }
});

app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));
app.use("/api/v1", workflowsRouter);
