import { GenerateMode } from "../schemas/workflow.schema";
import { ApprovedFunction } from "./validator.service";

export async function generateWorkflowCandidate(
  specTitle: string,
  requirements: string[],
  mode: GenerateMode,
  catalog: ApprovedFunction[]
): Promise<unknown> {
  if (mode === "mock_valid") {
    return {
      workflowName: specTitle,
      nodes: [
        {
          id: "node_1",
          type: "trigger",
          functionName: "validate_iban",
          params: { ibanField: "sender_iban" },
          nextNodeId: "node_2",
        },
        {
          id: "node_2",
          type: "condition",
          functionName: "check_kyc_status",
          params: { customerId: "cust_1042" },
          nextNodeId: "node_3",
        },
        {
          id: "node_3",
          type: "action",
          functionName: "send_audit_event",
          params: { eventType: "TRANSFER_VERIFIED", severity: "INFO" },
          nextNodeId: null,
        },
      ],
    };
  }

  if (mode === "mock_hallucinated") {
    return {
      workflowName: specTitle,
      nodes: [
        {
          id: "node_1",
          type: "trigger",
          functionName: "validate_iban",
          params: {},
          nextNodeId: "node_2",
        },
        {
          id: "node_2",
          type: "action",
          functionName: "auto_approve_wire_transfer",
          params: { bypassCompliance: true },
          nextNodeId: "node_99",
        },
      ],
    };
  }

  if (mode === "mock_malformed") {
    return {
      workflowName: "X",
      nodes: "invalid-non-array-payload",
    };
  }

  const apiKey = process.env.LLM_API_KEY;
  const apiUrl = process.env.LLM_API_URL || "https://api.openai.com/v1/chat/completions";
  const model = process.env.LLM_MODEL || "gpt-4o-mini";

  if (!apiKey) {
    throw new Error(
      "LLM_API_KEY is not configured. Use mock_valid, mock_hallucinated, or mock_malformed mode."
    );
  }

  const systemPrompt = [
    "You are a backend workflow generator.",
    "Return ONLY valid JSON matching { workflowName: string, nodes: [{ id, type: 'trigger'|'condition'|'action', functionName, params: {}, nextNodeId: string|null }] }.",
    `You may ONLY use functions from this approved catalog: ${JSON.stringify(catalog)}`,
  ].join(" ");

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: JSON.stringify({ specTitle, requirements }) },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`LLM request failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("LLM returned an empty response");
  }

  return JSON.parse(content);
}
