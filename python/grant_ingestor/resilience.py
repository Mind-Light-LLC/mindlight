"""
Resilience utilities — Rate limiting, circuit breakers, retry logic.
Extracted from grant_harvester_v2.py for reuse across all adapters.
"""

import time
import requests
from .config import get_logger

logger = get_logger("resilience")


class RateLimiter:
    """Token bucket rate limiter. Tracks requests per time window."""

    def __init__(self, max_requests: int = 30, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests: list[float] = []
        self.total_waits = 0
        self.total_wait_time = 0.0

    def acquire(self):
        """Wait if necessary, then record a request."""
        now = time.time()
        self.requests = [t for t in self.requests if now - t < self.window_seconds]
        if len(self.requests) >= self.max_requests:
            sleep_time = self.window_seconds - (now - self.requests[0]) + 0.1
            if sleep_time > 0:
                logger.debug(f"Rate limit: sleeping {sleep_time:.1f}s")
                self.total_waits += 1
                self.total_wait_time += sleep_time
                time.sleep(sleep_time)
        self.requests.append(time.time())

    def stats(self) -> dict:
        return {"total_waits": self.total_waits, "total_wait_time_s": round(self.total_wait_time, 1)}


class CircuitBreaker:
    """
    Circuit breaker pattern.
    After failure_threshold consecutive failures, opens and fails fast
    for recovery_timeout seconds.
    """
    CLOSED = "closed"
    OPEN = "open"
    HALF_OPEN = "half_open"

    def __init__(self, failure_threshold: int = 5, recovery_timeout: int = 60):
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.state = self.CLOSED
        self.failure_count = 0
        self.last_failure_time = 0.0
        self.total_trips = 0

    def allow_request(self) -> bool:
        if self.state == self.CLOSED:
            return True
        if self.state == self.OPEN:
            if time.time() - self.last_failure_time > self.recovery_timeout:
                self.state = self.HALF_OPEN
                logger.info("Circuit breaker: HALF_OPEN (testing recovery)")
                return True
            return False
        return True  # HALF_OPEN

    def record_success(self):
        if self.state == self.HALF_OPEN:
            self.state = self.CLOSED
            logger.info("Circuit breaker: CLOSED (recovered)")
        self.failure_count = 0

    def record_failure(self):
        self.failure_count += 1
        self.last_failure_time = time.time()
        if self.state == self.HALF_OPEN:
            self.state = self.OPEN
            self.total_trips += 1
            logger.warning(f"Circuit breaker: OPEN (recovery failed)")
        elif self.failure_count >= self.failure_threshold:
            self.state = self.OPEN
            self.total_trips += 1
            logger.warning(f"Circuit breaker: OPEN after {self.failure_count} failures")

    def stats(self) -> dict:
        return {"state": self.state, "failure_count": self.failure_count, "total_trips": self.total_trips}


def retry_with_backoff(func, max_retries=3, base_delay=1.0):
    """Execute a function with exponential backoff on failure."""
    last_error = None
    for attempt in range(max_retries + 1):
        try:
            result = func()
            if hasattr(result, "status_code"):
                if result.status_code == 429:
                    retry_after = int(result.headers.get("Retry-After", base_delay * (2 ** attempt)))
                    logger.warning(f"429 rate limited, waiting {retry_after}s (attempt {attempt + 1})")
                    time.sleep(retry_after)
                    continue
                if result.status_code >= 500:
                    delay = base_delay * (2 ** attempt)
                    logger.warning(f"{result.status_code} server error, retrying in {delay}s")
                    time.sleep(delay)
                    continue
            return result
        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as e:
            last_error = e
            delay = base_delay * (2 ** attempt)
            logger.warning(f"Connection error, retrying in {delay}s: {e}")
            time.sleep(delay)
        except Exception:
            raise
    if last_error:
        raise last_error
    return None
