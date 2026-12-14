"""
Phase 2 — Per-source harvest caps: concurrency, smooth RPS throttle, circuit breaker.

Registry fields: harvestMaxConcurrency, rateLimitRps (see grantSources.json).
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

import requests

from .config import get_logger
from .resilience import CircuitBreaker
from .source_registry import get_source_definition

logger = get_logger("harvest_budget")


@dataclass(frozen=True)
class HarvestBudget:
    """Caps for one adapter-alias run (may cover multiple registry keys)."""

    max_workers: int
    rps: float | None
    source_keys: tuple[str, ...]


def build_harvest_budget(
    *,
    adapter_alias: str,
    adapter_alias_to_registry_keys: Mapping[str, Sequence[str]],
    max_workers_cap: int = 16,
) -> HarvestBudget:
    """Combine registry limits for every key tied to this adapter implementation."""
    keys = tuple(adapter_alias_to_registry_keys.get(adapter_alias, ()))
    concurrencies: list[int] = []
    rpss: list[float] = []
    for key in keys:
        dfn = get_source_definition(key)
        if not dfn:
            continue
        if dfn.harvest_max_concurrency and int(dfn.harvest_max_concurrency) > 0:
            concurrencies.append(min(int(dfn.harvest_max_concurrency), max_workers_cap))
        if dfn.rate_limit_rps is not None and float(dfn.rate_limit_rps) > 0:
            rpss.append(float(dfn.rate_limit_rps))
    workers = max(concurrencies) if concurrencies else 1
    workers = max(1, workers)
    rps = min(rpss) if rpss else None
    return HarvestBudget(max_workers=workers, rps=rps, source_keys=keys)


class _RpsThrottle:
    """Thread-safe spacing between acquires (~RPS globally across workers)."""

    def __init__(self, rps: float) -> None:
        self._min_interval = 1.0 / max(float(rps), 0.01)
        self._lock = threading.Lock()
        self._last_acquire = 0.0
        self.total_waits = 0
        self.total_wait_s = 0.0

    def acquire(self) -> None:
        with self._lock:
            now = time.time()
            gap = self._last_acquire + self._min_interval - now
            if gap > 0:
                self.total_waits += 1
                self.total_wait_s += gap
                time.sleep(gap)
                now = time.time()
            self._last_acquire = now

    def stats(self) -> dict[str, float | int]:
        return {"rps_total_waits": self.total_waits, "rps_total_wait_s": round(self.total_wait_s, 3)}


def upstream_error_should_trip_breaker(exc: BaseException) -> bool:
    if isinstance(exc, requests.HTTPError):
        code = exc.response.status_code if exc.response is not None else 0
        return code == 429 or code >= 500
    return isinstance(exc, (requests.Timeout, requests.ConnectionError))


def log_harvest_event(
    *,
    adapter_alias: str,
    batch_id: str,
    stage: str,
    discovery_run_id: str | None,
    opportunity_id: str | None,
    duration_ms: int,
    ok: bool,
    extra: str | None = None,
) -> None:
    suffix = f" extra={extra}" if extra else ""
    dr = discovery_run_id or "-"
    oid = opportunity_id or "-"
    logger.info(
        f"harvest_event adapter={adapter_alias} batch={batch_id} discovery_run={dr} "
        f"stage={stage} opportunity_id={oid} duration_ms={duration_ms} ok={ok}{suffix}"
    )


class HarvestUpstreamGate:
    """Throttle + breaker shared by parallel harvest detail workers."""

    def __init__(
        self,
        *,
        budget: HarvestBudget,
        breaker_failures: int = 5,
        breaker_recovery_s: int = 120,
    ) -> None:
        self._breaker = CircuitBreaker(
            failure_threshold=breaker_failures,
            recovery_timeout=breaker_recovery_s,
        )
        self._throttle: _RpsThrottle | None
        if budget.rps is not None and budget.rps > 0:
            self._throttle = _RpsThrottle(budget.rps)
        else:
            self._throttle = None

    @property
    def breaker(self) -> CircuitBreaker:
        return self._breaker

    def allow_detail_fetch(self) -> bool:
        return self._breaker.allow_request()

    def throttle_spacing(self) -> None:
        if self._throttle:
            self._throttle.acquire()

    def note_success(self) -> None:
        self._breaker.record_success()

    def note_failure_maybe_trip(self, exc: BaseException) -> None:
        if upstream_error_should_trip_breaker(exc):
            self._breaker.record_failure()

    def stats_payload(self) -> dict[str, Any]:
        payload: dict[str, Any] = {"circuit_breaker": self._breaker.stats()}
        if self._throttle:
            payload["rps_throttle"] = self._throttle.stats()
        return payload
