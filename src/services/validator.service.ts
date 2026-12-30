import { GeneratedWorkflow, GeneratedWorkflowSchema } from "../schemas/workflow.schema";

export interface ApprovedFunction {
  name: string;
  required_params: string[];
}

export interface ValidationResult {
  valid: boolean;
  workflow?: GeneratedWorkflow;
  errors: string[];
}

export function validateAiWorkflow(
  rawOutput: unknown,
  catalog: ApprovedFunction[]
): ValidationResult {
  const parsed = GeneratedWorkflowSchema.safeParse(rawOutput);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map(
        (issue) =>
          `Schema error at '${issue.path.map((p) => String(p)).join(".") || "root"}': ${issue.message}`
      ),
    };
  }

  const workflow = parsed.data;
  const errors: string[] = [];
  const catalogMap = new Map(catalog.map((fn) => [fn.name, fn]));
  const nodeIds = new Set<string>();

  for (const node of workflow.nodes) {
    if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node ID detected: '${node.id}'`);
    }
    nodeIds.add(node.id);

    const catalogFn = catalogMap.get(node.functionName);
    if (!catalogFn) {
      errors.push(
        `Hallucinated function '${node.functionName}' in node '${node.id}' is not in approved catalog`
      );
      continue;
    }

    for (const reqParam of catalogFn.required_params) {
      const value = node.params[reqParam];
      if (value === undefined || value === null || value === "") {
        errors.push(
          `Node '${node.id}' (${node.functionName}) missing required parameter '${reqParam}'`
        );
      }
    }
  }

  for (const node of workflow.nodes) {
    if (node.nextNodeId !== null) {
      if (node.nextNodeId === node.id) {
        errors.push(`Self-loop detected on node '${node.id}'`);
      } else if (!nodeIds.has(node.nextNodeId)) {
        errors.push(
          `Node '${node.id}' points to non-existent nextNodeId '${node.nextNodeId}'`
        );
      }
    }
  }

  return errors.length === 0
    ? { valid: true, workflow, errors: [] }
    : { valid: false, errors };
}
