"""
Incident model — persisted incident lifecycle.

Replaces the in-memory dict in services/workflow/incident_tracker.py.
Each row represents one risk incident from DETECTED through RESOLVED.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Incident(Base):
    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(
        String, primary_key=True, default=lambda: str(uuid.uuid4())
    )
    audit_trail_id: Mapped[str] = mapped_column(
        String, unique=True, nullable=False, index=True
    )

    # Vendor context
    vendor_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    vendor_name: Mapped[str] = mapped_column(String, nullable=False)

    # Signal classification
    signal_type: Mapped[str] = mapped_column(String, nullable=False)
    dimension: Mapped[str] = mapped_column(String, nullable=False)
    severity: Mapped[int] = mapped_column(Integer, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    risk_band: Mapped[str] = mapped_column(String, nullable=False, index=True)

    # Assignment
    assigned_to: Mapped[str] = mapped_column(String, nullable=False, default="Vendor Risk Team")
    assigned_role: Mapped[str] = mapped_column(String, nullable=False, default="Vendor Risk")

    # Regulatory
    regulatory_flag: Mapped[str | None] = mapped_column(String, nullable=True)

    # State machine
    state: Mapped[str] = mapped_column(
        String, nullable=False, default="DETECTED", index=True
    )

    # AI recommendation — stored as JSON text
    recommendation_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Full event timeline — stored as JSON array text
    timeline_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    # Timestamps
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    resolved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        Index("ix_incidents_vendor_state", "vendor_id", "state"),
        Index("ix_incidents_created_at", "created_at"),
    )
