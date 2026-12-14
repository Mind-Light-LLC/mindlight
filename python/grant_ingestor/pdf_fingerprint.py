"""Download PDF URL and fingerprint bytes for orchestrator skip-reparse."""

from __future__ import annotations

import hashlib

import requests

MAX_PDF_BYTES = 50 * 1024 * 1024


def sha256_pdf_url(url: str) -> tuple[str | None, bytes | None]:
    """
    Download PDF (streaming, capped). Returns (hex_digest, full_bytes_or_none).
    On non-PDF HTTP error digest is None.
    """
    headers = {"User-Agent": "Mozilla/5.0 MindLight Grant Ingestor (+https://mindlight.studio)"}
    resp = requests.get(url, headers=headers, timeout=120, stream=True)
    resp.raise_for_status()

    ctype = (resp.headers.get("Content-Type") or "").lower()
    path_low = url.lower().split("?")[0]
    looks_pdf = "pdf" in ctype or path_low.endswith(".pdf")
    if not looks_pdf:
        return None, None

    h = hashlib.sha256()
    chunks: list[bytes] = []
    total = 0
    for piece in resp.iter_content(chunk_size=65536):
        if not piece:
            continue
        total += len(piece)
        if total > MAX_PDF_BYTES:
            return None, None
        h.update(piece)
        chunks.append(piece)
    blob = b"".join(chunks)
    return h.hexdigest(), blob
