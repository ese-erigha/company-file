import time
from collections.abc import Callable

Transport = Callable[[str], str | bytes]

SEC_MAX_REQUESTS_PER_SECOND = 10


class SecClient:
    """One HTTP client for SEC requests. Tests pass a transport and do not use the network."""

    def __init__(
        self,
        email: str,
        transport: Transport,
        sleep: Callable[[float], None] = time.sleep,
        now: Callable[[], float] = time.monotonic,
    ) -> None:
        if email.strip() == "":
            raise ValueError("SEC_CONTACT_EMAIL is required.")
        self._email = email
        self._transport = transport
        self._sleep = sleep
        self._now = now
        self._min_interval = 1 / SEC_MAX_REQUESTS_PER_SECOND
        self._last = 0.0

    @property
    def user_agent(self) -> str:
        return f"Company File {self._email}"

    def get(self, url: str) -> str:
        return self.get_bytes(url).decode("utf-8", errors="replace")

    def get_bytes(self, url: str) -> bytes:
        self._wait()
        raw = self._transport(url)
        if isinstance(raw, bytes):
            return raw
        return raw.encode("utf-8")

    def _wait(self) -> None:
        if self._last == 0.0:
            self._last = self._now()
            return
        elapsed = self._now() - self._last
        if elapsed < self._min_interval:
            self._sleep(self._min_interval - elapsed)
        self._last = self._now()
