import json
import os
from collections.abc import Callable
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from ingest.fetch_filings import ParseBody, download_and_parse


def health_payload() -> dict[str, bool]:
    return {"ok": True}


def parse_request(payload: dict[str, object]) -> ParseBody:
    email = payload.get("email")
    if not isinstance(email, str) or email.strip() == "":
        email = os.environ.get("SEC_CONTACT_EMAIL", "")
    return download_and_parse(payload, email)


class HealthHandler(BaseHTTPRequestHandler):
    parser: Callable[[dict[str, object]], ParseBody] = staticmethod(parse_request)

    def do_GET(self) -> None:
        path = self.path.split("?", maxsplit=1)[0]
        if path != "/health":
            self._send(404, b"")
            return
        self._json(200, health_payload())

    def do_POST(self) -> None:
        path = self.path.split("?", maxsplit=1)[0]
        if path != "/parse":
            self._send(404, b"")
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            self._json(400, invalid_json_body())
            return
        if not isinstance(payload, dict):
            self._json(400, invalid_json_body())
            return
        self._json(200, HealthHandler.parser(payload))

    def _json(self, status: int, body: object) -> None:
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def _send(self, status: int, body: bytes) -> None:
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)


def invalid_json_body() -> dict[str, object]:
    return {"ok": False, "failureReason": "The request body is not JSON."}


def main() -> None:
    server = ThreadingHTTPServer(("0.0.0.0", 8080), HealthHandler)
    server.serve_forever()


if __name__ == "__main__":
    main()
