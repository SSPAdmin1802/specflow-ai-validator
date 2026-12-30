import { Router, Request, Response } from "express";
import { pool } from "../db/pool";
import { GenerateRequestSchema } from "../schemas/workflow.schema";
import { generateWorkflowCandidate } from "../services/generator.service";
import { ApprovedFunction, validateAiWorkflow } from "../services/validator.service";

export const workflowsRouter = Router();

workflowsRouter.get("/functions", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      "SELECT id, name, category, required_params, description FROM approved_functions ORDER BY id ASC"
    );
    res.json({ count: result.rowCount, functions: result.rows });
  } catch (err) {
    console.error("Failed to fetch functions:", err);
    res.status(500).json({ error: "Failed to fetch approved functions" });
  }
});

workflowsRouter.post("/workflows/generate", async (req: Request, res: Response) => {
  const parsedReq = GenerateRequestSchema.safeParse(req.body);
  if (!parsedReq.success) {
    res.status(400).json({
      error: "Invalid request payload",
      details: parsedReq.error.issues,
    });
    return;
  }

  const { specTitle, requirements, mode } = parsedReq.data;
  const startedAt = Date.now();
  const client = await pool.connect();

  try {
    const catalogRes = await client.query<ApprovedFunction>(
      "SELECT name, required_params FROM approved_functions"
    );
    const catalog = catalogRes.rows;

    const rawAiOutput = await generateWorkflowCandidate(specTitle, requirements, mode, catalog);
    const validation = validateAiWorkflow(rawAiOutput, catalog);
    const latencyMs = Date.now() - startedAt;

    await client.query("BEGIN");

    const runRes = await client.query<{ id: string }>(
      `INSERT INTO workflow_runs
        (spec_title, input_spec, raw_ai_output, status, validation_errors, latency_ms)
       VALUES ($1, $2::jsonb, $3::jsonb, $4, $5::jsonb, $6)
       RETURNING id`,
      [
        specTitle,
        JSON.stringify({ requirements, mode }),
        JSON.stringify(rawAiOutput),
        validation.valid ? "PASSED" : "REJECTED",
        JSON.stringify(validation.errors),
        latencyMs,
      ]
    );

    const runId = runRes.rows[0].id;

    if (!validation.valid || !validation.workflow) {
      await client.query("COMMIT");
      res.status(422).json({
        runId,
        status: "REJECTED",
        latencyMs,
        errors: validation.errors,
      });
      return;
    }

    const wfRes = await client.query<{ id: string }>(
      `INSERT INTO validated_workflows (run_id, name, nodes)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id`,
      [runId, validation.workflow.workflowName, JSON.stringify(validation.workflow.nodes)]
    );

    await client.query("COMMIT");

    res.status(201).json({
      runId,
      workflowId: wfRes.rows[0].id,
      status: "PASSED",
      latencyMs,
      workflow: validation.workflow,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    const message = err instanceof Error ? err.message : "Unexpected server error";
    console.error("Workflow generation error:", err);
    res.status(500).json({ error: message });
  } finally {
    client.release();
  }
});

workflowsRouter.get("/runs", async (req: Request, res: Response) => {
  try {
    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.toUpperCase() : undefined;
    const statusFilter =
      rawStatus === "PASSED" || rawStatus === "REJECTED" ? rawStatus : null;

    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const queryText = statusFilter
      ? `SELECT id, spec_title, status, validation_errors, latency_ms, created_at
         FROM workflow_runs
         WHERE status = $1
         ORDER BY created_at DESC
         LIMIT $2 OFFSET $3`
      : `SELECT id, spec_title, status, validation_errors, latency_ms, created_at
         FROM workflow_runs
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`;

    const queryParams = statusFilter ? [statusFilter, limit, offset] : [limit, offset];
    const result = await pool.query(queryText, queryParams);

    res.json({
      count: result.rowCount,
      limit,
      offset,
      runs: result.rows,
    });
  } catch (err) {
    console.error("Failed to fetch runs:", err);
    res.status(500).json({ error: "Failed to fetch workflow runs" });
  }
});

workflowsRouter.get("/workflows", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, run_id, name, nodes, created_at
       FROM validated_workflows
       ORDER BY created_at DESC
       LIMIT 20`
    );
    res.json({ count: result.rowCount, workflows: result.rows });
  } catch (err) {
    console.error("Failed to fetch validated workflows:", err);
    res.status(500).json({ error: "Failed to fetch validated workflows" });
  }
});
