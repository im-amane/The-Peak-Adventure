import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    handler = lambda *args, **kwargs: SimpleHTTPRequestHandler(*args, directory=".", **kwargs)
    ThreadingHTTPServer(("0.0.0.0", port), handler).serve_forever()
