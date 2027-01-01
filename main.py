"""Peak Adventure web server (Belmo deploy).

Serves the game files in this directory. Standard library only,
so no extra packages are needed. Belmo start command: python3 main.py
"""

import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


def main() -> None:
    port = int(os.environ.get("PORT", "8000"))
    directory = os.path.dirname(os.path.abspath(__file__))
    handler = partial(SimpleHTTPRequestHandler, directory=directory)
    server = ThreadingHTTPServer(("0.0.0.0", port), handler)
    print(f"Peak Adventure serving on port {port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
