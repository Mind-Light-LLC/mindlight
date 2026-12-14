"""Unit tests for Phase 1 solicitation gate helpers."""

from __future__ import annotations

import unittest

from grant_ingestor.solicitation_gate import (
    solicitation_fields_after_upsert,
    solicitation_fields_from_db_urls,
)


class TestSolicitationGate(unittest.TestCase):
    def test_forecast_from_raw_flag(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url=None,
            nofo_file_url=None,
            additional_info_url=None,
            raw_data={"is_forecast": True},
        )
        self.assertEqual(row["solicitation_resolution_status"], "exempt")
        self.assertEqual(row["solicitation_exempt_reason"], "forecast_only")

    def test_forecast_from_status_string(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url=None,
            nofo_file_url=None,
            additional_info_url=None,
            raw_data={"opportunity_status": "forecast"},
        )
        self.assertEqual(row["solicitation_resolution_status"], "exempt")

    def test_pdf_url_promotes_to_rfp_pdf(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url="https://grants.gov/Download/GetFile/foo.pdf",
            nofo_file_url=None,
            additional_info_url=None,
            raw_data={},
        )
        self.assertEqual(row["solicitation_resolution_status"], "rfp_pdf")
        self.assertIsNone(row["solicitation_exempt_reason"])
        self.assertTrue(row["is_discoverable"])

    def test_additional_info_pdf_path(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url=None,
            nofo_file_url=None,
            additional_info_url="https://example.com/files/rfp_guide.PDF?utm=1",
            raw_data={},
        )
        self.assertEqual(row["solicitation_resolution_status"], "rfp_pdf")
        self.assertTrue(row["is_discoverable"])

    def test_default_pending(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url=None,
            nofo_file_url=None,
            additional_info_url="https://www.grants.gov/view-opportunity/foo",
            raw_data={"opportunity_status": "posted"},
        )
        self.assertEqual(row["solicitation_resolution_status"], "pending_nofo")
        self.assertTrue(row["is_discoverable"])

    def test_promote_from_db_urls(self):
        p = solicitation_fields_from_db_urls(
            solicitation_pdf_url=None,
            nofo_file_url="https://x.test/doc.pdf",
        )
        self.assertEqual(p["solicitation_resolution_status"], "rfp_pdf")

        empty = solicitation_fields_from_db_urls(
            solicitation_pdf_url=None,
            nofo_file_url="https://x.test/overview",
        )
        self.assertEqual(empty, {})

    def test_login_wall_exempt_discoverable(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url=None,
            nofo_file_url=None,
            additional_info_url=None,
            raw_data={"upstream_access": {"kind": "login_wall", "confidence": "high"}},
        )
        self.assertEqual(row["solicitation_resolution_status"], "exempt")
        self.assertEqual(row["solicitation_exempt_reason"], "authenticated_upstream_detail")
        self.assertTrue(row["is_discoverable"])

    def test_rate_limited_not_discoverable(self):
        row = solicitation_fields_after_upsert(
            solicitation_pdf_url=None,
            nofo_file_url=None,
            additional_info_url=None,
            raw_data={"upstream_access": {"kind": "rate_limited"}},
        )
        self.assertEqual(row["solicitation_exempt_reason"], "upstream_rate_limited")
        self.assertFalse(row["is_discoverable"])
