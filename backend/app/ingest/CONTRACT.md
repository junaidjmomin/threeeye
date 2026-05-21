# Ingestion handoff contract (Person A → Person B)

```
Connector.fetch(entities)  →  RawSignal
normalize(raw)             →  NormalizedSignal | None (dropped if too short)
dispatch(normalized)       →  Celery tasks.process_signal.delay(json)
```

## NormalizedSignal fields (Person A owns)

| Field | Description |
|-------|-------------|
| `source` | Connector name (`news_feed`, `cert_in`, …) |
| `raw_text` | Full text for parser (max 8k chars) |
| `url` | Source link |
| `published_at` | ISO datetime |
| `vendor_hint` | Matched vendor display name (may be null) |
| `signal_type_hint` | From `SOURCE_SIGNAL_TYPE_HINT` in normalizer |
| `extra` | Connector-specific metadata |

## Person B responsibilities

- `process_signal`: parse → persist `Signal` → `rescore_vendor.delay(vendor_id)`
- Use `vendor_hint` when LLM/heuristic confidence is low
- Call `rescore_vendor` only after signal is persisted

## Rescore trigger

Person B owns when to rescore: always after a signal is matched to a `vendor_id`.
