import pytest


@pytest.mark.asyncio
async def test_vendor_signals_empty_list(client, auth_headers, seeded_vendor):
    if not auth_headers:
        pytest.skip("Auth not available")
    vid = seeded_vendor["id"]
    resp = await client.get(
        f"/api/v1/vendors/{vid}/signals",
        headers=auth_headers,
    )
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
