"""Offline tests for state portal URL discovery (Phase 3)."""

from __future__ import annotations

import unittest

from grant_ingestor.adapters.state_portal_discovery import collect_listing_url_candidates


class TestStatePortalDiscovery(unittest.TestCase):
    def test_html_index_finds_grant_discovery_path(self):
        html = '''
        <html><body>
        <a href="/grant-discovery/sample-program/">Sample</a>
        <a href="https://other.example.com/evil">Off domain</a>
        </body></html>
        '''
        urls = collect_listing_url_candidates(
            html,
            portal_url="https://www.ofa.nv.gov/grant-discovery/",
            allowed_domains=["ofa.nv.gov", "www.ofa.nv.gov"],
            mode="html_index",
        )
        self.assertTrue(any("/grant-discovery/" in u for u in urls))
        self.assertTrue(all("ofa.nv.gov" in u for u in urls))

    def test_api_mode_keeps_ca_grants_slug(self):
        html = '<html><body><a href="/grants/cal-fire-restoration/">C</a></body></html>'
        urls = collect_listing_url_candidates(
            html,
            portal_url="https://www.grants.ca.gov/grants/",
            allowed_domains=["grants.ca.gov", "www.grants.ca.gov"],
            mode="api",
        )
        self.assertTrue(any("/grants/" in u for u in urls))
