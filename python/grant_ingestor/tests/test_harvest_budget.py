"""Tests for Phase 2 harvest budgeting (rates, breaker signals)."""

from __future__ import annotations

import unittest
from unittest.mock import MagicMock

import requests


class TestHarvestBudgetHelpers(unittest.TestCase):
    def test_upstream_error_should_trip_429_and_503(self):
        from grant_ingestor.harvest_budget import upstream_error_should_trip_breaker

        for code in (429, 500, 503):
            with self.subTest(code=code):
                exc = requests.HTTPError()
                exc.response = MagicMock()
                exc.response.status_code = code
                self.assertTrue(upstream_error_should_trip_breaker(exc))

    def test_upstream_error_ignore_404(self):
        from grant_ingestor.harvest_budget import upstream_error_should_trip_breaker

        exc = requests.HTTPError()
        exc.response = MagicMock()
        exc.response.status_code = 404
        self.assertFalse(upstream_error_should_trip_breaker(exc))


class TestBuildHarvestBudget(unittest.TestCase):
    def test_unknown_adapter_safe_defaults(self):
        from grant_ingestor.harvest_budget import build_harvest_budget

        b = build_harvest_budget(adapter_alias="no_such", adapter_alias_to_registry_keys={})
        self.assertEqual(b.max_workers, 1)
        self.assertIsNone(b.rps)
        self.assertEqual(b.source_keys, ())

    def test_federal_registry_caps(self):
        from grant_ingestor.harvest_budget import build_harvest_budget

        b = build_harvest_budget(
            adapter_alias="federal",
            adapter_alias_to_registry_keys={"federal": ["grants_gov"]},
        )
        self.assertEqual(b.source_keys, ("grants_gov",))
        self.assertGreaterEqual(b.max_workers, 1)
        self.assertLessEqual(b.max_workers, 16)
        self.assertIsNotNone(b.rps)
        self.assertGreater(b.rps or 0, 0)


class TestHarvestUpstreamGate(unittest.TestCase):
    def test_gate_stats_payload(self):
        from grant_ingestor.harvest_budget import HarvestBudget, HarvestUpstreamGate

        gate = HarvestUpstreamGate(budget=HarvestBudget(max_workers=2, rps=10.0, source_keys=("x",)))
        body = gate.stats_payload()
        self.assertIn("circuit_breaker", body)
        self.assertIn("rps_throttle", body)
