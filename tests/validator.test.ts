import { describe, it, expect } from "vitest";
import { validateAiWorkflow, ApprovedFunction } from "../src/services/validator.service";

const mockCatalog: ApprovedFunction[] = [
  { name: "validate_iban", required_params: ["ibanField"] },
  { name: "check_kyc_status", required_params: ["customerId"] },
  { name: "send_audit_event", required_params: ["eventType", "severity"] },
];

describe("validateAiWorkflow guardrails", () => {
  it("accepts a structurally and semantically valid workflow", () => {
    const result = validateAiWorkflow(
      {
        workflowName: "SEPA Transfer Check",
        nodes: [
          {
            id: "n1",
            type: "trigger",
            functionName: "validate_iban",
            params: { ibanField: "sender_iban" },
            nextNodeId: "n2",
          },
          {
            id: "n2",
            type: "action",
            functionName: "send_audit_event",
            params: { eventType: "CHECKED", severity: "INFO" },
            nextNodeId: null,
          },
        ],
      },
      mockCatalog
    );

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.workflow?.nodes).toHaveLength(2);
  });

  it("rejects malformed JSON structure via Zod", () => {
    const result = validateAiWorkflow(
      { workflowName: "X", nodes: "not-an-array" },
      mockCatalog
    );

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("Schema error"))).toBe(true);
  });

  it("rejects hallucinated functions not present in the approved catalog", () => {
    const result = validateAiWorkflow(
      {
        workflowName: "Hallucinated Flow",
        nodes: [
          {
            id: "n1",
            type: "action",
            functionName: "bypass_kyc_silently",
            params: {},
            nextNodeId: null,
          },
        ],
      },
      mockCatalog
    );

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("Hallucinated function 'bypass_kyc_silently'");
  });

  it("rejects approved functions missing required parameters", () => {
    const result = validateAiWorkflow(
      {
        workflowName: "Missing Param Flow",
        nodes: [
          {
            id: "n1",
            type: "action",
            functionName: "send_audit_event",
            params: { eventType: "LOGIN" },
            nextNodeId: null,
          },
        ],
      },
      mockCatalog
    );

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain("missing required parameter 'severity'");
  });

  it("rejects duplicate node IDs", () => {
    const result = validateAiWorkflow(
      {
        workflowName: "Duplicate ID Flow",
        nodes: [
          {
            id: "n1",
            type: "trigger",
            functionName: "validate_iban",
            params: { ibanField: "iban" },
            nextNodeId: null,
          },
          {
            id: "n1",
            type: "condition",
            functionName: "check_kyc_status",
            params: { customerId: "123" },
            nextNodeId: null,
          },
        ],
      },
      mockCatalog
    );

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("Duplicate node ID detected: 'n1'"))).toBe(true);
  });

  it("rejects self-loops and dangling nextNodeId references", () => {
    const result = validateAiWorkflow(
      {
        workflowName: "Broken Graph Flow",
        nodes: [
          {
            id: "n1",
            type: "trigger",
            functionName: "validate_iban",
            params: { ibanField: "iban" },
            nextNodeId: "n1",
          },
          {
            id: "n2",
            type: "condition",
            functionName: "check_kyc_status",
            params: { customerId: "123" },
            nextNodeId: "n999",
          },
        ],
      },
      mockCatalog
    );

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("Self-loop detected on node 'n1'"))).toBe(true);
    expect(result.errors.some((e) => e.includes("non-existent nextNodeId 'n999'"))).toBe(true);
  });
});
