from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    """Serve the game without browser caching during development."""

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    address = ("127.0.0.1", 8000)
    print("Neon Coast Rush BUILD 1.6.0")
    print("Open http://localhost:8000")
    print("Press Ctrl+C to stop the server.")
    ThreadingHTTPServer(address, NoCacheHandler).serve_forever()
