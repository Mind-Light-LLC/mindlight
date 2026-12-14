"""Upstream identifier enrichment (Phase 3 state portals)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import unittest

from grant_ingestor.canonical_normalize import build_upstream_identifiers


@dataclass
class _FakeGrant:
    title: str = "T"
    funder_name: str = "F"
    source: str = "california_state_portal"
    source_id: str = "ca-abc"
    grant_type: str = "state"
    raw_data: dict[str, Any] = field(default_factory=dict)


class TestUpstreamMeta(unittest.TestCase):
    def test_portal_detail_in_upstream(self):
        g = _FakeGrant(
            raw_data={"portal_detail_url": "https://www.grants.ca.gov/foo", "portal_mode": "api"},
        )
        up = build_upstream_identifiers(g)
        self.assertEqual(up["portal_detail_url"], "https://www.grants.ca.gov/foo")
        self.assertEqual(up["portal_mode"], "api")

    def test_upstream_access_echoed_when_present(self):
        g = _FakeGrant(
            raw_data={
                "portal_detail_url": "https://x.test/p",
                "upstream_access": {"kind": "login_wall", "final_url": "https://x.test/login"},
            },
        )
        up = build_upstream_identifiers(g)
        self.assertEqual(up["upstream_access"]["kind"], "login_wall")
