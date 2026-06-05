# Third Eye - Vendor Guardian

## Problem Statement

This project addresses the Union Bank of India problem statement **"Continuous Vendor Monitoring for Risk Management and Compliance."** Third Eye is a Vendor Guardian platform that consolidates third-party risk signals, scores vendors across nine dimensions, and helps bank teams manage RBI, CERT-In, and DPDP-aware incident response.

## Live Demo

No public deployment is available yet. Run the application locally using the instructions below.

- Live Demo: Not deployed
- Demo Video: https://www.youtube.com/watch?v=KPbLeUoKK7E

## Core Features

- Continuous vendor monitoring across cybersecurity, regulatory, operational, news and legal, financial health, data privacy, concentration, ESG, and fourth-party risk dimensions.
- Vendor registry with risk scores, risk bands, score history, signals, audit events, incidents, rescoring, and live analysis.
- Risk Command Center with alerts, workflow tracking, CERT-In six-hour countdowns, compliance checks, and report generation.
- External signal ingestion connectors for news feeds, CVE/NVD, CERT-In, RBI enforcement, Shodan, Have I Been Pwned, and MCA21.
- Policy-as-Code rules for RBI IT Outsourcing Directions, RBI Cybersecurity Framework, CERT-In reporting, DPDP Act exposure, and SEBI/MCA21 anomalies.
- Digital Twin blast-radius simulation using a directed vendor dependency graph.
- Twelve-month predictive vendor failure analysis using a pre-trained LightGBM model with human-readable risk factors.
- Optional Sepolia consortium proof of concept for broadcasting SHA-256-hashed vendor risk signals through a Solidity smart contract and MCP agent.

## Tech Stack

- React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, and Radix UI
- TanStack Query, Axios, React Router, Framer Motion, D3.js, Recharts, and React Three Fiber
- Python 3.11+, FastAPI, SQLAlchemy Async, Alembic, and Pydantic
- PostgreSQL 16, Redis 7, and Celery
- LightGBM, scikit-learn, Pandas, NumPy, and NetworkX
- Anthropic, OpenAI, or Azure OpenAI integration with heuristic and template fallbacks
- Solidity 0.8.20, Hardhat, Web3.py, MCP, and optional 0G Compute integration
- Docker Compose, Helm, AWS EKS deployment blueprints, and GitHub Actions

## How to Run Locally

### Prerequisites

- Git
- Python 3.11+
- Node.js 20+ and npm
- Docker Desktop or Docker Engine with Compose

### 1. Clone the Repository

The React frontend is included as a Git submodule.

```bash
git clone --recurse-submodules https://github.com/junaidjmomin/threeeye.git
cd threeeye
```

If the repository was cloned without submodules:

```bash
git submodule update --init --recursive
```

### 2. Start the Backend

```bash
cd backend
cp .env.example .env
docker compose up -d postgres redis

python -m venv .venv
```

Activate the environment:

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1
```

```bash
# macOS or Linux
source .venv/bin/activate
```

Install dependencies, migrate the database, seed fictional demo records, and start FastAPI:

```bash
pip install -r requirements.txt
python -m alembic upgrade head
python -m scripts.seed
uvicorn app.main:app --reload --port 8000
```

Backend API documentation:

```text
http://localhost:8000/docs
```

### 3. Start the Frontend

Open a second terminal:

```bash
cd vendor-guardian
cp .env.local.example .env.local
npm install
npm run dev
```

Open:

```text
http://localhost:8080
```

Demo login:

```text
Email:    admin@thirdeye.io
Password: thirdeye_admin
```

### 4. Optional: Retrain the Predictive Model

A pre-trained model is committed for the demo. To regenerate it:

```bash
cd backend
python -m ml.predictive_failure.train_model
```

## Project Structure

```text
backend/
  app/api/v1/                 FastAPI routes for auth, vendors, alerts, workflows,
                              compliance, reports, ingestion, simulation, and AI features
  app/engine/                 Rule engine, signal parsing, scoring, and LLM providers
  app/ingest/                 External signal connectors and normalization pipeline
  app/models/                 SQLAlchemy database models
  app/services/               Vendor scoring and analysis services
  app/workers/                Celery tasks and scheduled ingestion jobs
  ml/predictive_failure/      Synthetic dataset, feature engineering, LightGBM trainer,
                              committed model, and explainability helpers
  services/digital_twin/      NetworkX dependency graph and blast-radius simulation
  services/workflow/          Incident, workflow, and audit orchestration
  scripts/seed.py             Fictional application demo data
  tests/                      Backend API, integration, and unit tests

vendor-guardian/              React frontend submodule
  src/components/             Shared UI, charts, gauges, clocks, and visualizations
  src/hooks/api/              TanStack Query API hooks
  src/pages/                  Dashboard and operational application screens
  src/test/                   Frontend unit and component tests
  e2e/                        Playwright flow tests

blockchain/                   Sepolia RiskConsortium Solidity proof of concept
mcp-server/                   MCP tools for consortium signals and optional 0G inference
deploy/helm/                  Staging and production Helm blueprint
docs/                         Architecture reference material
```

## Dataset

All project data is synthetic or fictional. No real bank, customer, employee, or vendor data is used.

The predictive model dataset is generated by `backend/ml/predictive_failure/generate_synthetic_vendor_data.py` with a fixed random seed for reproducibility.

- 508 synthetic vendor telemetry records
- 15 raw columns
- 13 engineered model features
- Four labels: `STABLE`, `WATCH`, `HIGH`, and `CRITICAL`

Raw telemetry includes:

- SLA and cybersecurity scores
- Incident count and downtime hours
- Financial health and compliance scores
- Regulatory flags, patching delay, and audit findings
- Risk trend, vendor tier, and previous incidents

Committed label distribution:

| Risk Band | Records |
|---|---:|
| Stable | 315 |
| Watch | 185 |
| High | 5 |
| Critical | 3 |

The seeded application database is also fictional. It contains 10 vendors, 7 alerts, 6 workflows, 5 compliance checks, 6 reports, and sample consortium records for local demonstrations.

## Model Performance (on Synthetic Test Set)

The repository includes a four-class LightGBM training pipeline and a committed pre-trained model. The trainer uses an 80/20 stratified split and `class_weight="balanced"` to account for label imbalance.

The repository does **not** commit a final benchmark export with precision, recall, F1, or AUC values. To keep the submission honest, those metrics should be regenerated from the current environment:

```bash
cd backend
python -m ml.predictive_failure.train_model
```

The trainer prints a scikit-learn classification report. The checked-in verification script also validates the synthetic dataset, model artifact, feature engineering, Digital Twin simulation, API response shape, and prediction spot checks:

```bash
cd backend
python verify_phase2.py
```

The prediction API returns:

- Probability of a `HIGH` or `CRITICAL` vendor failure outcome
- Projected risk band
- Confidence score
- Per-class probabilities
- Human-readable contributing risk factors
- A twelve-month forecast trajectory

## Testing

Backend:

```bash
cd backend
ruff check app tests
pytest tests -v
python verify_phase2.py
```

Frontend:

```bash
cd vendor-guardian
npm run lint
npm run test
npm run build
```

Repository-level structural checks:

```bash
python verify_frontend.py
python verify_helm.py
```

## Known Limitations

- The dataset and seeded database are synthetic and fictional. Production scoring would require validated bank and vendor data, retraining, calibration, and model governance.
- External connector coverage depends on source availability and API keys. Some connectors use fallbacks or skip execution when credentials are not configured.
- LLM-enhanced recommendations and reports require provider credentials. The application intentionally falls back to heuristic recommendations and structured report templates without them.
- The consortium implementation is a Sepolia proof of concept. A permissioned inter-bank deployment, such as Hyperledger Fabric, remains future work.
- Some backend orchestration endpoints under signals, audit, recommendations, and simulation still require JWT authorization hardening before production use.
- The AWS EKS and Helm files are deployment blueprints with placeholders. There is no active hosted environment in this repository.
- The frontend container workflow needs a `vendor-guardian/Dockerfile`, and backend container dependency installation should be aligned with `backend/requirements.txt` before using the image pipeline as-is.
- The demo seed uses static scenario dates and should not be treated as live vendor intelligence.

## Team

Team Name: **ARKA**

| Team Member | Contribution |
|---|---|
| Sereena Thomas | Web development and AI/ML |
| Junaid Momin | Blockchain and backend |
| Saumitra Gurav | AI/ML and backend |
| Atharva Chaudhari | Full-stack development |

## Contact

For queries about this submission:

- Team Name: ARKA
- Institute: Fr Conceicao Rodrigues College of Engineering
- Email: junaidmominofficial@gmail.com

**iDEA 2.0 Phase 2 Submission**
