from app.ingest.entity_context import VendorEntityRecord
from app.ingest.entity_match import match_cve_to_vendor, match_vendor_in_text


def test_match_vendor_in_text_prefers_longer_term():
    entities = [
        VendorEntityRecord(
            vendor_id="v001",
            display_name="Acme Payments Ltd.",
            legal_name="Acme Payments Limited",
            aliases=["Acme Pay"],
            domain="acmepayments.in",
        ),
        VendorEntityRecord(
            vendor_id="v002",
            display_name="TechServe Infrastructure",
            legal_name="TechServe Infrastructure Private Limited",
            domain="techserveinfra.com",
        ),
    ]
    text = "RBI action against TechServe Infrastructure for outsourcing breach"
    assert match_vendor_in_text(text, entities) == "TechServe Infrastructure"


def test_match_cve_to_vendor_by_keyword():
    entities = [
        VendorEntityRecord(
            vendor_id="v004",
            display_name="CloudSec Systems",
            legal_name="CloudSec Systems India Private Limited",
            product_keywords=["CloudSec", "firewall"],
        ),
    ]
    desc = "Critical vulnerability in CloudSec firewall appliances CVE-2024-1187"
    assert match_cve_to_vendor(desc, "CVE-2024-1187", entities) == "CloudSec Systems"
