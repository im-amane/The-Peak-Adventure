"""Peak Adventure deploy server.

Serves the built Vite app from dist/ when present, otherwise the repo root.
Standard library only — no external packages needed.
"""

import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
SERVE_DIR = DIST if os.path.isfile(os.path.join(DIST, "index.html")) else ROOT


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    handler = partial(SimpleHTTPRequestHandler, directory=SERVE_DIR)
    server = ThreadingHTTPServer(("0.0.0.0", port), handler)
    print(f"Peak Adventure serving {SERVE_DIR} on port {port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
