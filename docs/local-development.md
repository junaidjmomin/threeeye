# Local Development

## Frontend Only (No Credentials)

Requires Node.js 20+ and npm. From the root:

```bash
cd vendor-guardian
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:8080/login or `/`. Operational routes require the backend.
Do not inject fake sessions or API responses to present them as live.
Source is included directly; submodule initialization is no longer needed.

`src/lib/api.ts` defaults to `http://localhost:8000/api/v1` and
`ws://localhost:8000`. Optional `.env.local` can be copied from
`.env.local.example`; `VITE_*` variables are public and must never contain secrets.

## Disposable Backend Demo

Requires Python 3.11+. Run from `backend/` so imports and `.env` resolution work:

```bash
python -m venv .venv
```

Activate with `source .venv/bin/activate` on POSIX, or
`.\.venv\Scripts\Activate.ps1` in PowerShell. Then:

```bash
python -m pip install -r requirements.txt
```

Do not copy a credential-bearing environment. For SQLite, set these process
variables (PowerShell):

```powershell
$env:DATABASE_URL = "sqlite+aiosqlite:///./portfolio-demo.db"
$env:TESTING = "true"
$env:LLM_PROVIDER = "offline"
$env:ANTHROPIC_API_KEY = ""
$env:OPENAI_API_KEY = ""
$env:AZURE_OPENAI_API_KEY = ""
$env:SECRET_KEY = python -c "import secrets; print(secrets.token_urlsafe(32))"
python -m scripts.seed
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

POSIX equivalents use `export NAME=value`. Clear inherited provider keys and
ensure no credential-bearing `backend/.env` exists before running the app.
`offline` is intentionally not a provider implementation: guarded paths use
heuristics and other provider attempts fall back on failure.

**Warning:** `scripts.seed` drops and recreates configured database tables.
Use a new disposable database only. It creates a static demonstration account;
use the local seed script for access details, never a real account.
API docs: http://127.0.0.1:8000/docs. Startup also injects demonstration incidents.
Never expose either dev server publicly.

Redis is not required to render sign-in, read ordinary seeded records, or poll
active clocks over WebSocket. Queued rescoring and ingestion require Redis/workers.
The frontend expects other update events that are not wired to worker publishing;
the SQLite demo does not establish a distributed realtime pipeline.

## Optional PostgreSQL / Redis

Review `backend/docker-compose.yml`, set a matching local `DATABASE_URL`, then
start only `docker compose up -d postgres redis`. Do not start workers or Beat
for a passive preview: schedules can fetch external sources.

The Alembic chain starts with incidents/audit events, then alters `reports`, but
has no full initial schema migration. **Do not use `alembic upgrade head` as
fresh-database setup.** Seed creates ORM tables for the disposable demo; baseline
migration repair is separate production work.

## Verification

```bash
# vendor-guardian/
npm run build
npm run lint
npm run test

# backend/, activated venv and disposable DB environment
python -m ruff check app tests
python -m pytest tests/unit -q
```

Unit tests use mocked connector/provider clients. The broader API suite can fetch
external sources: review and isolate network access before running it. Use a
separate disposable test database, not the seeded demo.

Do not run chain deploy/broadcast scripts, MCP tools, live ingestion, cloud
deployment, or credentialed LLM calls for this preview.
Actual outcomes are in [verification](verification.md).
