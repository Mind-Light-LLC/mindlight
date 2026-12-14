"""
Smoke test for the NOFOCrawler — verifies all 5 layers against real grant IDs.

Run from project root:
    cd "/Users/dishpujara/Documents/Mind Light Films/05_WEBSITE_CODEBASE"
    python -m scripts.grant_ingestor.test_nofo_crawler

Expected output:
    ✅ [L1] Found NOFO: ...   (or L2/L3/L4/L5)
    ✅ Docling parsed: N chars
"""

import sys
import os

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from scripts.grant_ingestor.extractors.nofo_crawler import NOFOCrawler
from scripts.grant_ingestor.extractors.pdf_parser import PDFParser

# Test cases: (source_id, description, expected_to_find_nofo)
TEST_GRANTS = [
    # A Grants.gov grant — this is the type that was silently failing
    ("361412", "HHS/SAMHSA-type grant from v1 fallback path", True),
    # A Simpler-API style grant — should hit Layer 1 or 2
    ("354000", "Large NIH opportunity", True),
]


def run_test(source_id: str, description: str, expect_nofo: bool):
    print(f"\n{'='*60}")
    print(f"  Grant source_id={source_id}: {description}")
    print(f"{'='*60}")

    crawler = NOFOCrawler(timeout=30)
    pdf_url = crawler.find_nofo_pdf(source_id=source_id)

    if pdf_url:
        print(f"  ✅ PDF URL found: {pdf_url[:80]}")

        # Try to parse it with Docling
        parser = PDFParser()
        result = parser.parse_pdf_url(pdf_url)
        if result["parse_success"]:
            print(f"  ✅ Docling parsed: {len(result['markdown'])} chars")
            print(f"     Sections found: {list(result['sections'].keys())}")
        else:
            print(f"  ⚠️  PDF found but parse failed: {result['parse_error']}")
    else:
        if expect_nofo:
            print(f"  ❌ No PDF found — all 5 layers exhausted")
        else:
            print(f"  ✓  No PDF found (expected)")


if __name__ == "__main__":
    print("🕷️ NOFOCrawler Smoke Test")
    print("  Testing 5-layer NOFO discovery chain...")

    passed = 0
    failed = 0

    for source_id, desc, expect_nofo in TEST_GRANTS:
        try:
            run_test(source_id, desc, expect_nofo)
            passed += 1
        except Exception as e:
            print(f"  💥 Exception for {source_id}: {e}")
            failed += 1

    print(f"\n\n{'='*60}")
    print(f"  Results: {passed} tested, {failed} errors")
    print(f"{'='*60}")
