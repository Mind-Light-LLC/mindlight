"""Heuristics for login walls and blocked upstream access."""

from __future__ import annotations

import unittest

from grant_ingestor.upstream_access import classify_upstream_access, summarize_upstream_access_signals


class TestUpstreamAccess(unittest.TestCase):
    def test_http_429_rate_limited(self):
        s = classify_upstream_access(
            response_status=429,
            initial_url="https://example.com/grants",
            final_url="https://example.com/grants",
            html="<html></html>",
        )
        self.assertEqual(s["kind"], "rate_limited")

    def test_final_url_login_path(self):
        s = classify_upstream_access(
            response_status=200,
            initial_url="https://app.example.com/",
            final_url="https://app.example.com/login?next=/grants",
            html="<html><title>Sign in</title></html>",
        )
        self.assertEqual(s["kind"], "login_wall")

    def test_summarize_priority(self):
        summary = summarize_upstream_access_signals(
            [{"kind": "login_wall"}, {"kind": "rate_limited"}]
        )
        self.assertEqual(summary["dominant"], "rate_limited")
