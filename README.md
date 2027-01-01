# SpecFlow AI Validator
[![CI](https://github.com/SSPAdmin1802/specflow-ai-validator/actions/workflows/ci.yml/badge.svg)](https://github.com/SSPAdmin1802/specflow-ai-validator/actions/workflows/ci.yml)

A deterministic **Node.js, TypeScript, and PostgreSQL** backend gateway that validates LLM-generated workflow configurations before they can touch production systems.

Non-deterministic AI outputs frequently hallucinate function names, omit required parameters, or return broken JSON graphs. SpecFlow sits between an LLM and your database—enforcing strict **Zod** schema validation, an **approved PostgreSQL function catalog**, **graph integrity checks**, and **transactional audit logging** on every run.

---

## Architecture

```mermaid
flowchart LR
    A[Client Request / Spec] --> B[Express REST API + Zod Request Check]
    B --> C[Generator Service<br/>Mock Modes or OpenAI-Compatible LLM]
    C --> D[Deterministic Validator<br/>1. Zod Schema<br/>2. Approved PG Catalog & Params<br/>3. Graph Integrity]
    D -->|PASSED| E[(PostgreSQL Transaction<br/>workflow_runs + validated_workflows)]
    D -->|REJECTED| F[(PostgreSQL Audit Log<br/>workflow_runs + structured errors)]
    E --> G[201 Created]
    F --> H[422 Unprocessable Entity]
```

---

## Key Engineering Highlights

* **Zero-Trust AI Guardrails (`src/services/validator.service.ts`):** Rejects malformed payloads, hallucinated functions outside the DB allow-list, missing required parameters, duplicate node IDs, self-loops, and dangling `nextNodeId` references.
* **PostgreSQL Transactions & Parameterized SQL (`src/routes/workflows.routes.ts`):** Uses `node-postgres` (`pg`) with explicit `BEGIN` / `COMMIT` / `ROLLBACK` transactions, parameterized queries (`$1, $2`), `JSONB` payloads, and composite indexing (`idx_workflow_runs_status_created`) for fast audit filtering.
* **Recruiter-Friendly Demo Modes:** Supports `mock_valid`, `mock_hallucinated`, and `mock_malformed` out of the box—no LLM API key required to test pass/fail guardrails—plus an optional `llm` mode for live OpenAI-compatible endpoints.
* **Interactive API Docs:** OpenAPI 3.0 Swagger UI served at `/docs`.
* **Automated Quality & Containers:** 10 automated unit and HTTP API tests (**Vitest + Supertest**), multi-stage non-root **Dockerfile**, and **GitHub Actions CI** running typecheck, tests, and production builds on every push.

---

## Quick Start (Local)

### Prerequisites
* Node.js 22+
* Docker & Docker Compose

### 1. Start PostgreSQL (auto-runs schema migration & function catalog seed)
```bash
cp .env.example .env
docker compose up -d
```

### 2. Install & Run the API
```bash
npm install
npm run dev
```

* **Health Check:** `http://localhost:3000/health`
* **Swagger UI:** `http://localhost:3000/docs`

---

## API Endpoints & Examples

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service and PostgreSQL connectivity check |
| `GET` | `/docs` | Interactive OpenAPI / Swagger UI |
| `GET` | `/api/v1/functions` | List approved backend functions from PostgreSQL |
| `POST` | `/api/v1/workflows/generate` | Generate, validate, audit-log, and conditionally persist a workflow |
| `GET` | `/api/v1/runs` | Paginated audit trail (`?status=PASSED\|REJECTED&limit=20&offset=0`) |
| `GET` | `/api/v1/workflows` | List promoted, strictly validated workflows |

### Try a Valid Run (`201 Created`)
```bash
curl -X POST http://localhost:3000/api/v1/workflows/generate \
  -H "Content-Type: application/json" \
  -d '{"specTitle":"SEPA Transfer Guard","requirements":["Validate IBAN and KYC before logging audit event"],"mode":"mock_valid"}'
```

### Try a Hallucinated AI Output (`422 Unprocessable Entity`)
```bash
curl -X POST http://localhost:3000/api/v1/workflows/generate \
  -H "Content-Type: application/json" \
  -d '{"specTitle":"Unsafe Wire Flow","requirements":["Auto approve transfers"],"mode":"mock_hallucinated"}'
```

---

## Running Tests & Production Build

```bash
npm test              # Runs 10 Vitest + Supertest unit & HTTP API tests
npm run typecheck     # Strict TypeScript compiler check
npm run build         # Compiles TypeScript into dist/
docker build -t specflow-ai-validator .
```

---

## Design Trade-Offs

* **Raw SQL + `pg` over heavy ORMs:** Keeps relational schemas, `JSONB` columns, indexes, and transaction boundaries transparent and avoids ORM migration overhead.
* **Audit-first persistence:** Even rejected AI outputs are persisted in `workflow_runs` with latency and exact validation error arrays so teams can measure hallucination rates and refine prompts systematically.
* **Deterministic mocks for CI & evaluation:** Decouples automated testing and reviewer evaluation from external LLM availability and API billing.
