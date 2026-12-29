# Third Eye / Vendor Guardian

A team-built vendor-risk monitoring prototype for the Union Bank of India
**Continuous Vendor Monitoring for Risk Management and Compliance** problem
statement, created for the iDEA 2.0 Phase 2 submission.

Third Eye connects a React workspace to FastAPI for vendor records,
nine-dimension risk scoring, alerts, incident workflows, and audit views. It is
a portfolio demonstration, not a deployed banking product or compliance certification.

![Third Eye local landing page](docs/screenshots/landing.png)

## What Is Implemented

- Vendor registry, JWT login, dashboard, alerts, workflows, and report APIs.
- Signal connectors, normalization, entity matching, and Celery processing;
  availability and credentials vary, and dark-web ingestion is a stub.
- Weighted scoring, heuristic/model dimension scores, and policy-inspired rules.
- NetworkX failure simulation using a fictional vendor dependency graph.
- LightGBM classification trained on synthetic telemetry, with heuristic fallback.
- Optional Solidity/MCP consortium experiments, separate from the local app.

**No verified customer adoption, uptime SLA, financial impact, regulatory approval,
or public production deployment is claimed.** Seed records and forecast profiles
are demonstration data; some fixtures use real organization names in fictional scenarios.

## Visual Walkthrough

The [architecture diagram](docs/architecture.md) and
[runtime sequences](docs/sequences.md) describe the actual implementation.
The screenshot above is a real capture of the local production frontend preview,
not a dashboard mockup or evidence of customer use. See
[capture details](docs/screenshots/README.md).

## Run Locally

Use Python 3.11+ and Node.js 20+. The frontend-only preview needs no credentials,
database, paid API, or blockchain connection:

```bash
git clone https://github.com/junaidjmomin/third-eye.git
cd third-eye/vendor-guardian
npm ci
npm run dev -- --host 127.0.0.1
```

Open **http://127.0.0.1:8080/login**. Sign-in and operational pages require the backend.
Frontend source is included directly; no submodule initialization is needed.

For a disposable SQLite demo backend, optional PostgreSQL/Redis setup, and tests,
see [Local Development](docs/local-development.md). The seed command **resets its
configured database**. Never point it at an existing or shared database.

## Repository Map

| Path | Purpose |
| --- | --- |
| `vendor-guardian/` | React 18, TypeScript, Vite, Tailwind, shadcn/ui, TanStack Query, D3/Recharts |
| `backend/app/` | FastAPI routes, SQLAlchemy models, connectors, scoring/rules, Celery tasks |
| `backend/services/` | Incident orchestration, recommendation fallback, digital twin |
| `backend/ml/predictive_failure/` | Synthetic data, training, committed demonstration model |
| `blockchain/`, `mcp-server/` | Optional Sepolia and MCP/0G experiments; not needed locally |
| `deploy/helm/` | Unverified deployment blueprints, not a running environment |

## Engineering Notes

The production frontend build and all 28 frontend tests passed locally. See
[verification](docs/verification.md) for the environment, commands, warnings,
and checks that remain unverified.

The isolated [portfolio workflow](.github/workflows/portfolio-checks.yml) runs
the frontend build and tests, documentation checks, and repository hygiene guards.
It requires no application credentials or backing services and does not replace
the existing backend CI gates. Run the lightweight guards locally with:

```sh
python scripts/check_repository.py
node scripts/check-portfolio.mjs
```

- [Architecture and boundaries](docs/architecture.md)
- [Signal and incident sequences](docs/sequences.md)
- [Verification and known blockers](docs/verification.md)
- [Attribution and provenance](docs/provenance.md)

## Limitations

This is not production-ready. Several orchestration routes lack authentication,
the JWT signing default is development-only, and startup preloads demo incidents.
The migration chain does not bootstrap all tables on an empty database. The
synthetic classifier and illustrative monthly trajectories are not validated
failure probabilities. Recommendations and reports need human review; rules do
not establish legal compliance. Container and Helm paths have known gaps; passing
frontend checks does not validate backend services or deployment.

## Original Team

**ARKA**, Fr Conceicao Rodrigues College of Engineering:

| Member | Contribution recorded in the original README |
| --- | --- |
| Sereena Thomas | Web development and AI/ML |
| Junaid Momin | Blockchain and backend |
| Saumitra Gurav | AI/ML and backend |
| Atharva Chaudhari | Full-stack development |

Original submission contact: junaidmominofficial@gmail.com.
The original [demo video](https://www.youtube.com/watch?v=KPbLeUoKK7E) is retained
as a historical submission reference, not evidence of current deployment.

Original project code is licensed under the [MIT License](LICENSE), unless a
file or component states otherwise. ARKA contributor credits and third-party
notices remain intact; see [provenance](docs/provenance.md).
