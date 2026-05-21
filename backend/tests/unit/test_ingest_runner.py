from app.ingest.runner import list_ingest_sources


def test_list_ingest_sources_includes_core_connectors():
    sources = list_ingest_sources()
    ids = {s["id"] for s in sources}
    names = {s["sourceName"] for s in sources}
    assert "news" in ids
    assert "cert_in" in ids
    assert "mca21" in ids
    assert "news_feed" in names
    assert "cve_nvd" in names
