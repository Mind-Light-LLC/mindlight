#!/usr/bin/env python3
"""Canonical EIN storage format for public.nonprofits.

`nonprofits.ein` is stored hyphenated as XX-XXXXXXX, matching how the IRS presents an EIN and
what the Edge scout's formatEin (supabase/functions/scout/utils.ts) has always written.

This exists because the two onboarding arms disagreed. The Python assembler stored nine bare
digits while the Edge stored the hyphenated form, so an exact match on the `ein` column could
never see the other arm's rows and the same organization was onboarded twice. All Peoples
Community Center is in production twice for exactly this reason.

Note that matching should still go through `ein_norm`, a GENERATED ALWAYS column holding only
the digits. This module governs how the value is WRITTEN, not how it is compared, so a row
written before the formats converged still resolves correctly.

Deliberately dependency-free (no pandas) so the light-weight writers can import it.
"""

from __future__ import annotations

import re
from typing import Optional

EIN_STORAGE_RE = re.compile(r"^\d{2}-\d{7}$")


def ein_digits(raw: Optional[str]) -> Optional[str]:
    """Nine digits, or None when the input cannot be one.

    An eight-digit value is treated as an EIN that lost its leading zero, which matches the
    recovery in agents.enrichment.irs_gate.normalize_ein.
    """
    digits = re.sub(r"\D", "", str(raw or ""))
    if not digits:
        return None
    if len(digits) == 8:
        digits = digits.zfill(9)
    return digits if len(digits) == 9 else None


def format_ein(raw: Optional[str]) -> Optional[str]:
    """Canonical XX-XXXXXXX, or None when `raw` is not a usable EIN.

    Returning None rather than the original text is deliberate: a half-valid value written into
    `ein` would fail the storage format check and, worse, produce a junk `ein_norm` that a later
    dedup pass would treat as a real identity.
    """
    digits = ein_digits(raw)
    if digits is None:
        return None
    return f"{digits[:2]}-{digits[2:]}"


def is_storage_format(value: Optional[str]) -> bool:
    """True when `value` is already the canonical stored form."""
    return bool(value) and bool(EIN_STORAGE_RE.match(str(value)))
