import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const mockClient = {
  query: vi.fn(),
  release: vi.fn(),
};

vi.mock("../src/db/pool", () => ({
  pool: {
    query: vi.fn(),
    connect: vi.fn(async () => mockClient),
  },
}));

import { app } from "../src/app";
import { pool } from "../src/db/pool";

const seededCatalog = [
  { name: "validate_iban", required_params: ["ibanField"] },
  { name: "check_kyc_status", required_params: ["customerId"] },
  { name: "send_audit_event", required_params: ["eventType", "severity"] },
];

describe("SpecFlow HTTP API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /health returns 200 when database responds", async () => {
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ "?column?": 1 }] } as never);

    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      service: "specflow-ai-validator",
      status: "ok",
      db: "connected",
    });
  });

  it("POST /api/v1/workflows/generate returns 400 on invalid input payload", async () => {
    const res = await request(app)
      .post("/api/v1/workflows/generate")
      .send({ specTitle: "Hi", requirements: [] });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid request payload");
  });

  it("POST /api/v1/workflows/generate returns 201 and persists valid AI output", async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: seededCatalog })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [{ id: "run-123" }] })
      .mockResolvedValueOnce({ rows: [{ id: "wf-456" }] })
      .mockResolvedValueOnce({});

    const res = await request(app)
      .post("/api/v1/workflows/generate")
      .send({
        specTitle: "SEPA Transfer Guard",
        requirements: ["Validate IBAN and KYC before emitting audit event"],
        mode: "mock_valid",
      });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("PASSED");
    expect(res.body.workflowId).toBe("wf-456");
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });

  it("POST /api/v1/workflows/generate returns 422 and logs rejection for hallucinated AI output", async () => {
    mockClient.query
      .mockResolvedValueOnce({ rows: seededCatalog })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [{ id: "run-999" }] })
      .mockResolvedValueOnce({});

    const res = await request(app)
      .post("/api/v1/workflows/generate")
      .send({
        specTitle: "Unsafe Wire Flow",
        requirements: ["Auto approve transfers"],
        mode: "mock_hallucinated",
      });

    expect(res.status).toBe(422);
    expect(res.body.status).toBe("REJECTED");
    expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
    expect(mockClient.release).toHaveBeenCalledTimes(1);
  });
});
