import pytest


@pytest.mark.asyncio
async def test_ingest_sources_list(client, auth_headers):
    if not auth_headers:
        pytest.skip("Auth not available")
    resp = await client.get("/api/v1/ingest/sources", headers=auth_headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "sources" in data
    assert len(data["sources"]) >= 7


@pytest.mark.asyncio
async def test_ingest_test_endpoint_unknown_source(client, auth_headers):
    if not auth_headers:
        pytest.skip("Auth not available")
    resp = await client.post(
        "/api/v1/ingest/test/invalid_source",
        headers=auth_headers,
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_ingest_test_endpoint_cert_in_no_dispatch(client, auth_headers):
    if not auth_headers:
        pytest.skip("Auth not available")
    resp = await client.post(
        "/api/v1/ingest/test/cert_in?dispatch=false",
        headers=auth_headers,
        timeout=60.0,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["source"] == "cert_in"
    assert "fetched" in data
    assert data["dispatchEnabled"] is False
