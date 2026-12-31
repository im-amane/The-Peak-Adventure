"""Peak Adventure — game server + Telegram bot, ek hi process me.

Belmo: build `pip install -r requirements.txt`, start `python3 main.py`.
Environment variables: PORT (Belmo deta hai), BOT_TOKEN (BotFather se),
WEBAPP_URL (Mini App ki link, optional).
"""
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


def run_server() -> None:
    port = int(os.environ.get("PORT", "8000"))
    handler = lambda *args, **kwargs: SimpleHTTPRequestHandler(*args, directory=".", **kwargs)
    print(f"Game server port {port} par chal raha hai...")
    ThreadingHTTPServer(("0.0.0.0", port), handler).serve_forever()


if __name__ == "__main__":
    if os.environ.get("BOT_TOKEN", "").strip():
        # Game server peeche, bot aage (polling ko main thread chahiye)
        threading.Thread(target=run_server, daemon=True).start()
        from bot import run_bot

        run_bot()
    else:
        print("BOT_TOKEN nahi mila — sirf game server chalega.")
        run_server()
