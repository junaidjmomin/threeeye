# Runtime Sequences

## Optional Ingestion Pipeline

This requires source access, Redis, and workers. It was inspected but not
exercised against live services during portfolio verification.

```mermaid
sequenceDiagram
    participant Trigger as CLI / API / schedule
    participant Runner as Ingest runner
    participant DB as Database
    participant Source as Connector source
    participant Queue as Redis / Celery
    participant Task as process_signal
    participant Score as rescore_vendor
    Trigger->>Runner: run_ingest(source)
    Runner->>DB: Load vendor entities
    Runner->>Source: Fetch candidate signals
    Source-->>Runner: Raw signals
    Runner->>Runner: Normalize and validate
    alt dispatch enabled
        Runner->>Queue: Enqueue normalized signals
        Queue->>Task: Process signal
        Task->>Task: Match entity, parse (LLM or heuristic)
        Task->>DB: Persist signal
        Task->>Queue: Queue vendor rescoring
        Queue->>Score: Build dimension features
        Score->>Score: Score, correlate, compute band, evaluate rules
        Score->>DB: Update vendor and score audit log
        Score->>Queue: Trigger score-change handling if band changes
    else dispatch disabled
        Runner-->>Trigger: Fetch / normalization counts only
    end
```

Counts are not delivery guarantees: the dispatcher logs and swallows enqueue
failures. A successful HTTP response is not proof a worker ran.

## Demo Incident Lifecycle

This is a separate path; not every ingested signal creates the same incident object.

```mermaid
sequenceDiagram
    participant Entry as Startup preload / simulation API
    participant Sim as Signal simulator
    participant Manager as Workflow manager
    participant Rec as Recommendation engine
    participant DB as SQLAlchemy session
    Entry->>Sim: Inject demonstration scenario
    Sim->>DB: Resolve vendor and check duplicates
    Sim->>DB: Insert matching signal record
    Sim->>Manager: open_incident(signal, vendor context)
    Manager->>Rec: Generate mitigation context
    alt Provider key configured (not used in verification)
        Rec->>Rec: Try configured LLM; fall back on failure
    else No provider keys
        Rec->>Rec: Heuristic / template recommendation
    end
    Rec-->>Manager: Structured recommendation
    Manager->>Manager: Deterministic assignment
    Manager->>DB: Insert incident and audit events
    Manager-->>Sim: Incident details
    Entry->>DB: Commit through preload or request session
```

Assignments and audit events are database records, not outbound messages.
No real regulator notification, email, or bank integration is established here.
