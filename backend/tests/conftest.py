"""Test fixtures for the Third Eye backend."""
import asyncio

import pytest
from httpx import ASGITransport, AsyncClient

_db_available = False


async def _setup_db():
    """Create tables and seed admin user. Called once via asyncio.run() before tests."""
    from sqlalchemy import select

    import app.models  # noqa: F401 — registers all models with Base.metadata
    from app.core.database import Base, async_session_factory, engine
    from app.core.security import hash_password
    from app.models.user import User

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with async_session_factory() as session:
        result = await session.execute(select(User).where(User.email == "admin@thirdeye.io"))
        if result.scalar_one_or_none() is None:
            admin = User(
                email="admin@thirdeye.io",
                hashed_password=hash_password("thirdeye_admin"),
                full_name="Test Admin",
                role="admin",
                is_active=True,
            )
            session.add(admin)
            await session.commit()

    # Dispose pool so tests create fresh connections in their own event loop
    await engine.dispose()


@pytest.fixture(scope="session", autouse=True)
def setup_db():
    """Sync session fixture — uses asyncio.run() to avoid pytest-asyncio loop conflicts."""
    global _db_available
    try:
        asyncio.run(_setup_db())
        _db_available = True
    except Exception:
        _db_available = False


@pytest.fixture(autouse=True)
def _require_db_for_api_tests(request):
    path = str(request.fspath)
    if ("tests/api" in path or "tests/integration" in path) and not _db_available:
        pytest.skip("Database not available for API/integration tests")


@pytest.fixture
async def client():
    from app.main import app

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.fixture
async def auth_headers(client):
    """Return Authorization headers for a logged-in admin user."""
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin@thirdeye.io", "password": "thirdeye_admin"},
    )
    if resp.status_code == 200:
        token = resp.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}
    return {}


@pytest.fixture
async def seeded_vendor(client, auth_headers):
    """Create and return a test vendor."""
    resp = await client.post(
        "/api/v1/vendors",
        json={
            "name": "Test Vendor Ltd",
            "tier": "standard",
            "category": "Technology",
        },
        headers=auth_headers,
    )
    vendor_data = None
    if resp.status_code in (200, 201):
        vendor_data = resp.json()
    else:
        list_resp = await client.get("/api/v1/vendors", headers=auth_headers)
        if list_resp.status_code == 200 and list_resp.json():
            vendor_data = list_resp.json()[0]

    if vendor_data and _db_available:
        from app.core.database import async_session_factory
        from app.models.vendor_entity import VendorEntity

        async with async_session_factory() as session:
            existing = await session.get(VendorEntity, vendor_data["id"])
            if existing is None:
                session.add(VendorEntity(
                    vendor_id=vendor_data["id"],
                    legal_name=vendor_data.get("name", "Test Vendor Ltd"),
                    aliases=["Test Vendor"],
                    domain="testvendor.example.com",
                    product_keywords=["Test Vendor"],
                ))
                await session.commit()

    return vendor_data or {"id": "test-id", "name": "Test Vendor"}


@pytest.fixture
async def seeded_alert(seeded_vendor):
    """Create and return a test alert directly in the DB."""
    from app.core.database import async_session_factory
    from app.models.alert import Alert

    async with async_session_factory() as session:
        alert = Alert(
            vendor_id=seeded_vendor["id"],
            vendor_name=seeded_vendor["name"],
            severity="high",
            title="Test Alert - CI",
            description="Automated test alert for CI",
            dimension="cybersecurity",
            status="new",
        )
        session.add(alert)
        await session.commit()
        await session.refresh(alert)
        return {
            "id": alert.id,
            "status": alert.status,
            "severity": alert.severity,
            "vendorId": alert.vendor_id,
        }


@pytest.fixture
async def seeded_workflow(client, auth_headers, seeded_vendor):
    """Create and return a test workflow item."""
    resp = await client.post(
        "/api/v1/workflows",
        json={
            "vendorId": seeded_vendor["id"],
            "title": "Test workflow",
            "priority": "medium",
        },
        headers=auth_headers,
    )
    if resp.status_code in (200, 201):
        return resp.json()
    list_resp = await client.get("/api/v1/workflows", headers=auth_headers)
    if list_resp.status_code == 200 and list_resp.json():
        return list_resp.json()[0]
    return {"id": "test-wf-id", "status": "open"}
