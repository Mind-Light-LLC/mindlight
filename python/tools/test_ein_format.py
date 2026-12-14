#!/usr/bin/env python3
"""Tests for the canonical EIN storage format.

Run:
    ./.venv/bin/python -m unittest scripts.tools.test_ein_format
"""

from __future__ import annotations

import os
import sys
import unittest

_TOOLS_DIR = os.path.dirname(os.path.abspath(__file__))
if _TOOLS_DIR not in sys.path:
    sys.path.insert(0, _TOOLS_DIR)

import ein_format  # noqa: E402


class TestFormatEin(unittest.TestCase):
    def test_bare_digits_become_hyphenated(self):
        self.assertEqual(ein_format.format_ein("952669400"), "95-2669400")

    def test_already_hyphenated_is_unchanged(self):
        self.assertEqual(ein_format.format_ein("95-2669400"), "95-2669400")

    def test_both_production_spellings_converge(self):
        # The exact pair that produced two All Peoples Community Center rows.
        self.assertEqual(ein_format.format_ein("952669400"), ein_format.format_ein("95-2669400"))

    def test_eight_digits_recovers_the_leading_zero(self):
        self.assertEqual(ein_format.format_ein("12345678"), "01-2345678")

    def test_incidental_whitespace_and_punctuation(self):
        self.assertEqual(ein_format.format_ein("  95 2669400 "), "95-2669400")

    def test_unusable_input_returns_none(self):
        for bad in (None, "", "   ", "nan", "abcdefghi", "123", "1234567890123"):
            self.assertIsNone(ein_format.format_ein(bad), f"expected None for {bad!r}")

    def test_never_returns_partial_digits(self):
        # Returning raw digits would produce a junk ein_norm that dedup would trust.
        self.assertIsNone(ein_format.format_ein("123"))


class TestEinDigits(unittest.TestCase):
    def test_strips_to_nine_digits(self):
        self.assertEqual(ein_format.ein_digits("95-2669400"), "952669400")
        self.assertEqual(ein_format.ein_digits("952669400"), "952669400")

    def test_matches_the_generated_ein_norm_column(self):
        # ein_norm is regexp_replace(coalesce(ein,''), '\\D', '', 'g') on the stored value.
        stored = ein_format.format_ein("952669400")
        self.assertEqual(ein_format.ein_digits(stored), "952669400")

    def test_unusable_returns_none(self):
        self.assertIsNone(ein_format.ein_digits("abc"))
        self.assertIsNone(ein_format.ein_digits(None))


class TestIsStorageFormat(unittest.TestCase):
    def test_accepts_only_the_canonical_shape(self):
        self.assertTrue(ein_format.is_storage_format("95-2669400"))
        for bad in ("952669400", "9-52669400", "95-266940", "95-26694000", None, ""):
            self.assertFalse(ein_format.is_storage_format(bad), f"expected False for {bad!r}")


if __name__ == "__main__":
    unittest.main()
