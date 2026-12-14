"""Load Phase 3 state HTML fixtures from disk (offline regression)."""

from __future__ import annotations

from pathlib import Path
import unittest

from grant_ingestor.adapters.state_portal_discovery import collect_listing_url_candidates


_FIXTURES = Path(__file__).resolve().parent.parent / "fixtures" / "state"


class TestStateFixtureFiles(unittest.TestCase):
    def _load(self, name: str) -> str:
        return (_FIXTURES / name).read_text(encoding="utf-8")

    def test_california_api_fixture(self):
        html = self._load("california_state_portal_api_listing.snippet.html")
        urls = collect_listing_url_candidates(
            html,
            portal_url="https://www.grants.ca.gov/grants/",
            allowed_domains=["grants.ca.gov", "www.grants.ca.gov"],
            mode="api",
        )
        self.assertTrue(any("/grants/sample-restoration-program" in u for u in urls))

    def test_nevada_html_index_fixture(self):
        html = self._load("nevada_state_portal_html_index_listing.snippet.html")
        urls = collect_listing_url_candidates(
            html,
            portal_url="https://www.ofa.nv.gov/grant-discovery/",
            allowed_domains=["ofa.nv.gov", "www.ofa.nv.gov"],
            mode="html_index",
        )
        self.assertTrue(any("grant-discovery" in u and "coastal" in u for u in urls))

    def test_new_york_curated_agency_fixture(self):
        html = self._load("new_york_state_portal_curated_agency.snippet.html")
        urls = collect_listing_url_candidates(
            html,
            portal_url="https://grantsmanagement.ny.gov/",
            allowed_domains=["grantsmanagement.ny.gov"],
            mode="curated_agency",
        )
        self.assertEqual(
            len([u for u in urls if "/funding/competitive-grants/program-alpha/" in u]),
            1,
        )
