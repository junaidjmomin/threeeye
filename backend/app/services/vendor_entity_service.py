"""Load vendor entity records for ingestion."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ingest.entity_context import VendorEntityRecord
from app.models.vendor import Vendor
from app.models.vendor_entity import VendorEntity


async def load_entities(session: AsyncSession) -> list[VendorEntityRecord]:
    """Load all vendor entities; synthesize from Vendor.name if no entity row."""
    result = await session.execute(
        select(VendorEntity, Vendor.name).join(Vendor, Vendor.id == VendorEntity.vendor_id)
    )
    rows = result.all()
    if rows:
        return [
            VendorEntityRecord(
                vendor_id=str(ent.vendor_id),
                display_name=name,
                legal_name=ent.legal_name,
                aliases=tuple(ent.aliases or []),
                domain=ent.domain,
                cin=ent.cin,
                product_keywords=tuple(ent.product_keywords or []),
            )
            for ent, name in rows
        ]

    vendor_result = await session.execute(select(Vendor.id, Vendor.name))
    return [
        VendorEntityRecord(
            vendor_id=str(vid),
            display_name=name,
            legal_name=name,
        )
        for vid, name in vendor_result.fetchall()
        if name
    ]
