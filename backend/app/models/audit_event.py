"""
AuditEvent model — immutable, append-only event trail.

Replaces the in-memory list in services/workflow/audit_logger.py.
Rows are never updated or deleted — only inserted.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id: Mapped[str] = mapped_column(
        String, primary_key=True, default=lambda: str(uuid.uuid4())
    )

    # Link to incident (nullable — some events not tied to an incident)
    incident_id: Mapped[str | None] = mapped_column(
        String, nullable=True, index=True
    )

    # What happened
    action: Mapped[str] = mapped_column(String, nullable=False, index=True)
    actor: Mapped[str] = mapped_column(String, nullable=False)
    detail: Mapped[str] = mapped_column(Text, nullable=False)

    # Context
    vendor_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    vendor_name: Mapped[str] = mapped_column(String, nullable=False)
    signal_type: Mapped[str | None] = mapped_column(String, nullable=True)
    dimension: Mapped[str | None] = mapped_column(String, nullable=True)
    regulatory_flag: Mapped[str | None] = mapped_column(String, nullable=True)

    # Immutable timestamp
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )

    __table_args__ = (
        Index("ix_audit_vendor_timestamp", "vendor_id", "timestamp"),
        Index("ix_audit_incident_timestamp", "incident_id", "timestamp"),
    )
