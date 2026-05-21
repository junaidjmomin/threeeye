"""Celery worker modules — import so tasks register on worker startup."""
from app.workers import alert_tasks, ingest_tasks, score_tasks  # noqa: F401
