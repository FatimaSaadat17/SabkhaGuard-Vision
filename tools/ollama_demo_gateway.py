"""Expose just the mock allocation guide for a temporary public demo."""

import argparse
import http.client
import json
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DEFAULT_ORIGIN = "https://sabkha-guard-vision.vercel.app"
MAX_BODY = 8192
MAX_REPLY = 128 * 1024
REQUESTS_PER_MINUTE = 6


def upstream(path, payload=None, timeout=2):
    connection = http.client.HTTPConnection("127.0.0.1", 8080, timeout=timeout)
    try:
        if payload is None:
            connection.request("GET", path)
        else:
            connection.request(
                "POST", path, json.dumps(payload), {"Content-Type": "application/json"}
            )
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError("Allocation API request failed")
        body = response.read(MAX_REPLY + 1)
        if len(body) > MAX_REPLY:
            raise ValueError("Allocation API response too large")
        return json.loads(body)
    finally:
        connection.close()


def check_mock_plan():
    summary = upstream("/allocation/summary")
    if str(summary.get("data_status")).lower() != "mock":
        raise ValueError("The demo requires a mock allocation plan")


class DemoServer(ThreadingHTTPServer):
    def __init__(self, port, origins):
        super().__init__(("127.0.0.1", port), DemoHandler)
        self.origins = frozenset(origins)
        self.model_lock = threading.Lock()
        self.request_times = deque()
        self.connection_slots = threading.BoundedSemaphore(16)

    def process_request(self, request, client_address):
        if not self.connection_slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        request.settimeout(8)
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.connection_slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.connection_slots.release()


class DemoHandler(BaseHTTPRequestHandler):
    def log_message(self, _format, *_args):
        # Questions and visitor information stay out of the local logs.
        pass

    def respond(self, status, payload=None, retry=False):
        body = json.dumps(payload).encode("utf-8") if payload is not None else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Vary", "Origin")
        origin = self.headers.get("Origin")
        if origin in self.server.origins:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        if retry:
            self.send_header("Retry-After", "15")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_OPTIONS(self):
        if self.path != "/agent/query":
            self.respond(404, {"detail": "Not found"})
        elif self.headers.get("Origin") not in self.server.origins:
            self.respond(403, {"detail": "Use the SabkhaGuard dashboard"})
        else:
            self.respond(204)

    def do_GET(self):
        if self.path != "/health":
            self.respond(404, {"detail": "Not found"})
            return
        try:
            check_mock_plan()
        except (OSError, http.client.HTTPException, ValueError):
            self.respond(503, {"status": "unavailable"})
        else:
            self.respond(200, {"status": "ok"})

    def do_POST(self):
        if self.path != "/agent/query":
            self.respond(404, {"detail": "Not found"})
            return
        if self.headers.get("Origin") not in self.server.origins:
            self.respond(403, {"detail": "Use the SabkhaGuard dashboard"})
            return
        if self.headers.get_content_type() != "application/json":
            self.respond(415, {"detail": "Expected JSON"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY or self.headers.get("Transfer-Encoding"):
                raise ValueError("Invalid body size")
            request = json.loads(self.rfile.read(length))
            question = request.get("question") if isinstance(request, dict) else None
            if not isinstance(question, str) or not 2 <= len(question.strip()) <= 1000:
                raise ValueError("Invalid question")
            if request.get("provider") != "ollama":
                raise ValueError("Invalid provider")
        except (OSError, ValueError):
            self.respond(400, {"detail": "Send an Ollama question of 2–1000 characters."})
            return

        if not self.server.model_lock.acquire(blocking=False):
            self.respond(429, {"detail": "Qwen is answering another question."}, retry=True)
            return
        try:
            now = time.monotonic()
            times = self.server.request_times
            while times and now - times[0] >= 60:
                times.popleft()
            if len(times) >= REQUESTS_PER_MINUTE:
                self.respond(429, {"detail": "The demo is busy. Try again shortly."}, retry=True)
                return
            times.append(now)
            check_mock_plan()
            result = upstream("/agent/query", {"question": question.strip(), "provider": "ollama"}, timeout=65)
            if result.get("mode") != "ollama_qwen_tool_coordinator" or not result.get("answer"):
                raise ValueError("Invalid Ollama reply")
            self.respond(200, result)
        except (OSError, http.client.HTTPException, ValueError):
            self.respond(502, {"detail": "Qwen could not answer through the local demo API."})
        finally:
            self.server.model_lock.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8081)
    parser.add_argument("--allow-origin", action="append", default=[])
    args = parser.parse_args()
    check_mock_plan()
    with DemoServer(args.port, [DEFAULT_ORIGIN, *args.allow_origin]) as server:
        print(f"SabkhaGuard mock demo gateway on http://127.0.0.1:{server.server_port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
