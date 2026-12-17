import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")
PORT = int(os.environ.get("PORT") or os.environ.get("SERVER_PORT") or 8080)

ALLOWED_EXT = (".html", ".png", ".jpg", ".jpeg", ".webp", ".css", ".js", ".ico", ".mp3", ".ogg", ".wav")
ALLOWED_HOSTS = {"velov.ctrlfree.host", "localhost", "127.0.0.1"}


class GameHandler(SimpleHTTPRequestHandler):
    server_version = "ForestDelivery"
    sys_version = ""

    def list_directory(self, path):
        self.send_error(403, "Forbidden")
        return None

    def _is_request_allowed(self):
        path = self.path.split("?", 1)[0]
        if ".." in path or "/." in path:
            return False
        if path != "/" and not path.endswith(ALLOWED_EXT):
            return False

        if path.startswith("/assets/"):
            fetch_site = self.headers.get("Sec-Fetch-Site", "").strip().lower()
            if fetch_site and fetch_site not in ("same-origin", "same-site"):
                return False
            referer = self.headers.get("Referer", "").strip()
            if referer:
                ref_host = (urlparse(referer).hostname or "").lower()
                if ref_host and ref_host not in ALLOWED_HOSTS:
                    return False

        return True

    def do_GET(self):
        if not self._is_request_allowed():
            self.send_error(403, "Forbidden")
            return
        super().do_GET()

    def do_HEAD(self):
        if not self._is_request_allowed():
            self.send_error(403, "Forbidden")
            return
        super().do_HEAD()

    def end_headers(self):
        path = self.path.split("?", 1)[0]
        self.send_header(
            "Content-Security-Policy",
            "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        if path.startswith("/assets/"):
            self.send_header("Cache-Control", "public, max-age=86400")
        else:
            self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        super().end_headers()


if __name__ == "__main__":
    handler = partial(GameHandler, directory=PUBLIC_DIR)
    server = ThreadingHTTPServer(("0.0.0.0", PORT), handler)
    print(f"Serving Forest Delivery (public/) on 0.0.0.0:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
