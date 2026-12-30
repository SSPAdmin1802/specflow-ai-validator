import { z } from "zod";

export const WorkflowNodeSchema = z.object({
  id: z.string().min(1, "Node ID is required"),
  type: z.enum(["trigger", "condition", "action"]),
  functionName: z.string().min(1, "Function name is required"),
  params: z.record(z.string(), z.unknown()),
  nextNodeId: z.string().nullable(),
});

export const GeneratedWorkflowSchema = z.object({
  workflowName: z.string().min(3).max(150),
  nodes: z.array(WorkflowNodeSchema).min(1, "Workflow must contain at least one node"),
});

export const GenerateRequestSchema = z.object({
  specTitle: z.string().min(3).max(150),
  requirements: z.array(z.string().min(5)).min(1),
  mode: z
    .enum(["mock_valid", "mock_hallucinated", "mock_malformed", "llm"])
    .default("mock_valid"),
});

export type GenerateMode = z.infer<typeof GenerateRequestSchema>["mode"];
export type GeneratedWorkflow = z.infer<typeof GeneratedWorkflowSchema>;
export type WorkflowNode = z.infer<typeof WorkflowNodeSchema>;
