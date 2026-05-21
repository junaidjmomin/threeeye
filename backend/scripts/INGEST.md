# Data ingestion (Person A)

## Prerequisites

```bash
docker compose up -d postgres redis
python -m scripts.seed
```

## Run one connector (CLI)

```bash
cd backend
python -m scripts.run_ingest cert_in
python -m scripts.run_ingest news --dispatch   # also enqueue process_signal
```

## Run via API

```bash
# List sources
curl http://localhost:8000/api/v1/ingest/sources -H "Authorization: Bearer $TOKEN"

# Test fetch (no dispatch)
curl -X POST "http://localhost:8000/api/v1/ingest/test/news?dispatch=false" \
  -H "Authorization: Bearer $TOKEN"
```

## Celery batch ingest

Terminal 1 — worker:

```bash
celery -A app.workers.celery_app worker -l info
```

Terminal 2 — beat (scheduled ingest):

```bash
celery -A app.workers.celery_app beat -l info
```

Beat schedule: news 15m, CVE hourly, CERT-In hourly, RBI 6h, Shodan 6h, HIBP daily, MCA21 12h.

## API keys (optional)

Set in `.env`: `NEWS_API_KEY`, `NVD_API_KEY`, `SHODAN_API_KEY`, `HIBP_API_KEY`.

Without keys: news uses Google RSS; Shodan/HIBP skip.

## Handoff to Person B

Normalized signals → `tasks.process_signal` → DB `signals` → `tasks.rescore_vendor`.

See `app/ingest/CONTRACT.md`.
