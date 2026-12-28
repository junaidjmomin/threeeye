# Architecture

This describes inspected code, not a deployed cloud environment. Dashed arrows
require optional processes, credentials, or external services. Frontend consortium
pages read database fixtures, not a direct browser-to-chain integration.

```mermaid
flowchart TB
    Browser[React / Vite frontend]
    API[FastAPI: /api/v1]
    WS[WebSocket endpoint]
    DB[(SQLAlchemy database)]
    Demo[Startup demo incident preload]
    Rules[Scoring and policy-inspired rules]
    Twin[NetworkX digital twin]
    Network[Fictional JSON dependency graph]
    Predict[Predictive risk API]
    Model[Synthetic LightGBM model / heuristic fallback]
    Workflow[Incident and recommendation services]
    Sources[External signal sources]
    Ingest[Connectors / normalize / entity matching]
    Redis[(Redis Celery broker)]
    Worker[Celery tasks]
    LLM[Anthropic / OpenAI / Azure OpenAI]
    MCP[Separate MCP server]
    Chain[RiskConsortium / Sepolia]
    ZG[Optional 0G compute]

    Browser -->|HTTP / JWT on protected routes| API
    Browser --> WS
    WS -->|poll active clocks| DB
    API --> DB
    Demo --> Workflow
    Workflow --> DB
    Workflow -.-> LLM
    API --> Workflow
    API --> Rules
    API --> Twin
    Network --> Twin
    API --> Predict
    Model --> Predict
    Sources -.-> Ingest
    Ingest -->|load vendor entities| DB
    Ingest -.-> Redis
    Redis -.-> Worker
    Worker --> Rules
    Worker --> DB
    MCP -.-> Chain
    MCP -.-> ZG
```

## Boundaries

- `app/main.py` registers routers and automatically preloads demonstration
  incidents on startup. It is not a read-only health service.
- `app/ingest/runner.py` and `dispatcher.py` connect source fetches to Celery.
  Redis/workers are required for queued ingestion and rescoring. Dispatcher error
  handling can overstate dispatch counts.
- `app/engine/ml/scorer.py` uses a weighted heuristic if dimension models are
  absent. `app/services/scoring_service.py` combines nine scores; higher means safer.
- The digital twin reads `services/digital_twin/mock_vendor_network.json`.
  Predictive top-vendor profiles are hardcoded separately from the vendor database.
- `ml/predictive_failure/` uses synthetic labels. Monthly forecasts add an
  illustrative trajectory, not a trained longitudinal survival model.
- Incident/audit services use the same database. Application audit rows are not
  independently tamper-proof or immutable storage.
- The WebSocket handler polls database clock rows. Frontend handlers also expect
  score/alert/workflow updates, but the inspected workers do not publish them;
  no distributed realtime event bus is established by this implementation.
- MCP and blockchain directories are separate experiments, not UI prerequisites.
  Chain scripts can broadcast transactions; they were not run during cleanup.

## Security and Deployment

Core routes use JWT dependencies, but signals, audit, recommendations, and
simulation need authorization hardening. Seed/reset tooling, static demo access,
and development signing defaults must not be exposed publicly.

Helm files and the EKS reference are aspirational blueprints, not evidence of
legal compliance, residency guarantees, an active cluster, or measured availability.
