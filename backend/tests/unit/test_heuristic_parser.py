from app.engine.signals.heuristic_parser import parse_signal_heuristic


def test_heuristic_parser_matches_vendor_hint():
    parsed = parse_signal_heuristic(
        "Acme Payments Ltd. dark web credential dump RBI notified breach",
        ["Acme Payments Ltd.", "Other Vendor"],
        source="news_feed",
        vendor_hint="Acme Payments Ltd.",
    )
    assert parsed.vendor_name == "Acme Payments Ltd."
    assert parsed.severity >= 7
    assert parsed.dimension in ("cybersecurity", "newsLegal", "regulatory", "dataPrivacy")
    assert parsed.confidence >= 0.7
