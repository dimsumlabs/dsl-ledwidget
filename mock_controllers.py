#!/usr/bin/env python3
"""
Mock HTTP server that simulates multiple LED light controllers.

Each controller lives under its own subdirectory:
  GET  /<controller_id>/rgb         -> returns r,g,b,w plain text (one per line)
  POST /<controller_id>/rgb.lua     -> accepts ?r=..&g=..&b=..&w=.. query params
                                       responds with {"error":0,"message":"OK"}

The controllers mimic the real device quirk where 0 = max brightness
and 1023 = min brightness.
"""

from __future__ import annotations

import argparse
import json
import threading
from http import HTTPStatus
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlparse


class ControllerStore:
    """Thread-safe store for controller channel levels."""

    def __init__(self, controller_ids):
        self._values = {
            controller_id: {"r": 512, "g": 512, "b": 512, "w": 512}
            for controller_id in controller_ids
        }
        self._lock = threading.Lock()

    def list_ids(self):
        return list(self._values.keys())

    def get(self, controller_id):
        with self._lock:
            return dict(self._values[controller_id])

    def update(self, controller_id, new_values):
        with self._lock:
            self._values[controller_id].update(new_values)


class ControllerHandler(BaseHTTPRequestHandler):
    server_version = "MockControllerHTTP/1.0"

    def _send_not_found(self, message: str):
        self.send_response(HTTPStatus.NOT_FOUND)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(message.encode("utf-8"))

    def _send_method_not_allowed(self):
        self.send_response(HTTPStatus.METHOD_NOT_ALLOWED)
        self.end_headers()

    def do_GET(self):
        controller_id, endpoint = self._parse_path()
        if not controller_id:
            self._send_not_found("Unknown controller\n")
            return
        if endpoint != "rgb":
            self._send_not_found("Unknown endpoint\n")
            return

        values = self.server.store.get(controller_id)
        body = f"{values['r']}\n{values['g']}\n{values['b']}\n{values['w']}\n"
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body.encode("utf-8"))

    def do_POST(self):
        controller_id, endpoint = self._parse_path()
        if not controller_id:
            self._send_not_found("Unknown controller\n")
            return
        if endpoint != "rgb.lua":
            self._send_not_found("Unknown endpoint\n")
            return

        params = self._extract_channels()
        if params is None:
            self.send_response(HTTPStatus.BAD_REQUEST)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": 1, "message": "invalid params"}).encode("utf-8"))
            return

        self.server.store.update(controller_id, params)
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({"error": 0, "message": "OK"}).encode("utf-8"))

    def _extract_channels(self):
        parsed = urlparse(self.path)
        qs = parse_qs(parsed.query)
        channels = {}
        for channel in ("r", "g", "b", "w"):
            if channel not in qs:
                return None
            try:
                value = int(qs[channel][0])
            except (ValueError, TypeError):
                return None
            if not 0 <= value <= 1023:
                return None
            channels[channel] = value
        return channels

    def _parse_path(self):
        pieces = [piece for piece in self.path.split("?")[0].split("/") if piece]
        if len(pieces) != 2:
            return None, None
        controller_id, endpoint = pieces
        if controller_id not in self.server.store.list_ids():
            return None, None
        return controller_id, endpoint

    # Silence default logging unless verbose requested
    def log_message(self, format, *args):
        if getattr(self.server, "verbose", False):
            super().log_message(format, *args)


class MockControllerServer(ThreadingHTTPServer):
    def __init__(self, server_address, RequestHandlerClass, store, verbose=False):
        super().__init__(server_address, RequestHandlerClass)
        self.store = store
        self.verbose = verbose


def parse_args():
    parser = argparse.ArgumentParser(description="Mock LED controller HTTP server")
    parser.add_argument("--host", default="0.0.0.0", help="host interface (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8081, help="port to bind (default: 8081)")
    parser.add_argument(
        "--controllers",
        nargs="*",
        default=[f"controller-{i}" for i in range(1, 6)],
        help="list of controller IDs (default: controller-1..controller-5)",
    )
    parser.add_argument("--verbose", action="store_true", help="enable request logging")
    return parser.parse_args()


def main():
    args = parse_args()
    if not args.controllers:
        raise SystemExit("At least one controller id must be provided")
    store = ControllerStore(args.controllers)
    server = MockControllerServer((args.host, args.port), ControllerHandler, store, args.verbose)
    print(
        "Mock controllers running on http://%s:%s\nControllers: %s"
        % (args.host, args.port, ", ".join(store.list_ids()))
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down…")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

