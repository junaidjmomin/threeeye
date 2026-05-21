from datetime import datetime, timezone

from app.ingest.connectors.base import RawSignal
from app.ingest.normalizer import normalize, normalize_batch


def test_normalize_drops_short_text():
    raw = RawSignal(source="news_feed", raw_text="short")
    assert normalize(raw) is None


def test_normalize_batch_dedupes():
    ts = datetime.now(timezone.utc)
    raw_signals = [
        RawSignal(
            source="cert_in",
            raw_text="CERT-In Advisory: Critical vulnerability in payment systems " * 2,
            published_at=ts,
        ),
        RawSignal(
            source="cert_in",
            raw_text="CERT-In Advisory: Critical vulnerability in payment systems " * 2,
            published_at=ts,
        ),
    ]
    result = normalize_batch(raw_signals)
    assert len(result) == 1
    assert result[0].signal_type_hint == "CERT_IN_ADVISORY"
