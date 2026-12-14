"""
Configuration - Environment variables, AWS Sovereign client initialization, constants.
"""

import logging
import os
import sys

import requests
from dotenv import load_dotenv

from .source_registry import get_state_source_definitions

# -- Path Setup ----------------------------------------------------------------
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRIPTS_ROOT = os.path.join(PROJECT_ROOT, "scripts")

if SCRIPTS_ROOT not in sys.path:
    sys.path.insert(0, SCRIPTS_ROOT)
if os.path.join(SCRIPTS_ROOT, "tools") not in sys.path:
    sys.path.insert(0, os.path.join(SCRIPTS_ROOT, "tools"))

# -- Environment ---------------------------------------------------------------
load_dotenv(os.path.join(PROJECT_ROOT, ".env"), override=True)
load_dotenv(os.path.join(PROJECT_ROOT, ".env.local"), override=True)

PHIL_OPENAI_BASE_URL = os.getenv(
    "PHIL_OPENAI_BASE_URL", "https://sovereign-ai.mindlight.internal/v1"
).rstrip("/")
PHIL_OPENAI_API_KEY = os.getenv("PHIL_OPENAI_API_KEY")
SUPABASE_URL = os.getenv("VITE_SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

# -- Logging -------------------------------------------------------------------
LOG_FORMAT = "%(asctime)s | %(levelname)s | [%(name)s] %(message)s"


def get_logger(name: str, level: int = logging.INFO) -> logging.Logger:
    """Get a configured logger for a module."""
    logger = logging.getLogger(f"grant_ingestor.{name}")
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter(LOG_FORMAT))
        logger.addHandler(handler)
    logger.setLevel(level)
    return logger


# -- Supabase Client -----------------------------------------------------------
_supabase_client = None


def get_supabase():
    """Lazy-init Supabase admin client."""
    global _supabase_client
    if _supabase_client is None:
        from supabase import create_client

        if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
            raise ValueError("Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
        _supabase_client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    return _supabase_client


# -- AWS Sovereign LLM Client --------------------------------------------------
# `GEMINI_MODEL` and `get_gemini()` remain exported as adapter shims so sibling
# grant_ingestor modules (`adapters/state.py`, `extractors/ai_analyzer.py`)
# execute against Mind Light's AWS Sovereign endpoint (`phil-31b-lam-ops`).
SOVEREIGN_MODEL = os.getenv("PHIL_MODEL_BALANCED", "phil-31b-lam-ops")
GEMINI_MODEL = SOVEREIGN_MODEL


class _SovereignResponse:
    def __init__(self, text: str) -> None:
        self.text = text


class _SovereignModelsAdapter:
    def __init__(self, base_url: str, api_key: str) -> None:
        self._base_url = base_url.rstrip("/")
        self._api_key = api_key

    def generate_content(self, *, model: str = SOVEREIGN_MODEL, contents="", config=None):
        prompt = contents if isinstance(contents, str) else str(contents)
        cfg = config if isinstance(config, dict) else {}
        messages = []
        system_instruction = cfg.get("system_instruction")
        if system_instruction:
            messages.append({"role": "system", "content": str(system_instruction)})
        messages.append({"role": "user", "content": prompt})

        body: dict = {
            "model": model or SOVEREIGN_MODEL,
            "temperature": cfg.get("temperature", 0.1),
            "messages": messages,
        }
        if cfg.get("response_mime_type") == "application/json":
            body["response_format"] = {"type": "json_object"}

        resp = requests.post(
            f"{self._base_url}/chat/completions",
            headers={
                "Authorization": f"Bearer {self._api_key}",
                "Content-Type": "application/json",
            },
            json=body,
            timeout=90,
        )
        resp.raise_for_status()
        payload = resp.json()
        text = (payload.get("choices") or [{}])[0].get("message", {}).get("content", "")
        return _SovereignResponse(text)


class _SovereignCompatClient:
    def __init__(self, base_url: str, api_key: str) -> None:
        self.models = _SovereignModelsAdapter(base_url, api_key)


_sovereign_client = None


def get_gemini():
    """Lazy-init AWS Sovereign OpenAI-compatible client."""
    global _sovereign_client
    if _sovereign_client is None:
        api_key = os.getenv("PHIL_OPENAI_API_KEY") or PHIL_OPENAI_API_KEY
        if not api_key:
            raise ValueError("Missing PHIL_OPENAI_API_KEY")
        base_url = os.getenv("PHIL_OPENAI_BASE_URL", PHIL_OPENAI_BASE_URL)
        _sovereign_client = _SovereignCompatClient(base_url, api_key)
    return _sovereign_client


# -- API Endpoints -------------------------------------------------------------
GRANTS_GOV_SEARCH = "https://api.grants.gov/v1/api/search2"
GRANTS_GOV_DETAIL = "https://api.grants.gov/v1/api/fetchOpportunity"
# Simpler.Grants.gov was removed 2026-11-02. Federal harvest is Grants.gov only.
# Do not reintroduce SIMPLER_GRANTS_API_KEY. Provider-side revocation is still pending.

# -- State Portal Registry -----------------------------------------------------
STATE_PORTALS = {
    (definition.region or "").lower(): {
        "key": definition.key,
        "name": definition.name,
        "url": definition.base_url,
        "enabled": definition.enabled,
        "mode": definition.mode,
        "seed_urls": definition.seed_urls,
        "allowed_domains": definition.allowed_domains,
        "probe_status": definition.probe_status,
    }
    for definition in get_state_source_definitions()
    if definition.region
}
