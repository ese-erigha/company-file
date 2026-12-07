import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def health_payload() -> dict[str, bool]:
    return {"ok": True}


class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        path = self.path.split("?", maxsplit=1)[0]
        if path != "/health":
            self.send_response(404)
            self.end_headers()
            return
        body = json.dumps(health_payload()).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main() -> None:
    server = ThreadingHTTPServer(("0.0.0.0", 8080), HealthHandler)
    server.serve_forever()


if __name__ == "__main__":
    main()
