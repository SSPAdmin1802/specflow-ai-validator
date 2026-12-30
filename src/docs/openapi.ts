export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "SpecFlow AI Validator API",
    version: "1.0.0",
    description:
      "Deterministic TypeScript + PostgreSQL validation gateway that verifies LLM-generated backend workflows against strict Zod schemas, an approved function catalog, and graph integrity rules.",
  },
  paths: {
    "/health": {
      get: {
        summary: "Service and PostgreSQL health check",
        responses: {
          "200": { description: "Service healthy and connected to PostgreSQL" },
          "503": { description: "Database unavailable" },
        },
      },
    },
    "/api/v1/functions": {
      get: {
        summary: "List approved backend functions allowed for AI workflow generation",
        responses: { "200": { description: "Array of approved functions" } },
      },
    },
    "/api/v1/workflows/generate": {
      post: {
        summary: "Generate, validate, audit-log, and conditionally persist a workflow",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["specTitle", "requirements"],
                properties: {
                  specTitle: { type: "string", example: "SEPA Transfer Guard" },
                  requirements: {
                    type: "array",
                    items: { type: "string" },
                    example: ["Validate IBAN and KYC before emitting an audit event"],
                  },
                  mode: {
                    type: "string",
                    enum: ["mock_valid", "mock_hallucinated", "mock_malformed", "llm"],
                    default: "mock_valid",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Workflow passed all guardrails and was persisted" },
          "400": { description: "Invalid input request" },
          "422": { description: "AI output rejected by Zod, catalog, or graph guardrails" },
        },
      },
    },
    "/api/v1/runs": {
      get: {
        summary: "Paginated audit history of PASSED and REJECTED AI runs",
        parameters: [
          {
            name: "status",
            in: "query",
            schema: { type: "string", enum: ["PASSED", "REJECTED"] },
          },
          { name: "limit", in: "query", schema: { type: "integer", default: 20 } },
          { name: "offset", in: "query", schema: { type: "integer", default: 0 } },
        ],
        responses: { "200": { description: "Audit log records" } },
      },
    },
    "/api/v1/workflows": {
      get: {
        summary: "List promoted, strictly validated workflows",
        responses: { "200": { description: "Persisted valid workflows" } },
      },
    },
  },
};
