"""Vendor entity map — legal names, domains, CIN for ingestion matching."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class VendorEntity(Base):
    """Enrichment record per vendor for connector matching."""

    __tablename__ = "vendor_entities"

    vendor_id: Mapped[str] = mapped_column(
        String, ForeignKey("vendors.id", ondelete="CASCADE"), primary_key=True
    )
    legal_name: Mapped[str] = mapped_column(String, nullable=False)
    aliases: Mapped[list] = mapped_column(JSON, default=list)
    domain: Mapped[str | None] = mapped_column(String, nullable=True)
    cin: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    product_keywords: Mapped[list] = mapped_column(JSON, default=list)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
