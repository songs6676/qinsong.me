"""Serve only static web assets, selected notes and the bilingual home page for local preview."""

import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import webbrowser
from http.client import HTTPConnection
from threading import Thread
from urllib.parse import parse_qs, urlsplit

from about_page import introduction
from site_paths import CONTENT, LIBRARY, VAULT, WEB, WORKBENCH
from note_selection import WebsiteSelection
from publish_notes import refresh, watch


def homepage(expanded=False, *, root=WORKBENCH, library=LIBRARY):
    page = (WEB / "index.html").read_text(encoding="utf-8")
    try:
        manifest = (library / "notes.mjs").read_text(encoding="utf-8")
        notes = json.loads(manifest.removeprefix("export default ").strip().removesuffix(";"))
    except (OSError, ValueError):
        # A concurrent note index refresh should only affect links.
        notes = {}

    start, end = "<!-- ABOUT -->", "<!-- /ABOUT -->"
    head, _, rest = page.partition(start)
    _, marker, tail = rest.partition(end)
    if not marker:
        raise ValueError("Missing About markers")
    return head + start + introduction(root, notes, expanded) + end + tail


# Only the local reading view reloads after a successful export. Keep About
# and Favorites still while writing, and do no polling in a hidden tab.
LIVE_RELOAD = """<script>
(() => {
  const version = "VERSION";
  async function checkNotes() {
    if (document.hidden || !location.hash.startsWith("#world")) return;
    try {
      const response = await fetch("/__notes_version", {cache:"no-store"});
      if (response.ok && version !== await response.text()) location.reload();
    } catch {} // The local server may be restarting.
  }
  addEventListener("hashchange", checkNotes);
  document.addEventListener("visibilitychange", checkNotes);
  setInterval(checkNotes, 4000);
})();
</script>"""


class Preview(SimpleHTTPRequestHandler):
    library = LIBRARY

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB), **kwargs)

    def translate_path(self, path):
        resolved = Path(super().translate_path(path))
        # Never fall back to a private Workbench page when a draft is missing.
        if resolved.is_relative_to(WEB / "workbench"):
            resolved = self.library / resolved.relative_to(WEB / "workbench")
        return str(resolved)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def version(self):
        return str((self.library / "notes.mjs").stat().st_mtime_ns)

    def send_head(self):
        request = urlsplit(self.path)
        if request.path == "/__notes_version":
            data = self.version().encode()
            self.send_response_only(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)
            return
        if request.path not in ("/", "/index.html"):
            return super().send_head()
        mode = parse_qs(request.query).get("about")
        version = self.version()
        page = homepage(expanded=mode == ["expanded"], library=self.library)
        page = page.replace("</body>", LIVE_RELOAD.replace("VERSION", version) + "</body>")
        data = page.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)


def preview_ready(port):
    """Let both launchers reuse the same preview server to avoid building the notes twice."""
    conn = HTTPConnection("127.0.0.1", port, timeout=30)
    try:
        conn.request("GET", "/")
        response = conn.getresponse()
        if response.status != 200 or b'id="collection-view"' not in response.read():
            raise RuntimeError(f"端口 {port} 正在运行其他服务。")
        return True
    except ConnectionRefusedError:
        return False
    finally:
        conn.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4187)
    parser.add_argument("--open", action="store_true", help="Open the homepage, reusing a running preview")
    args = parser.parse_args()
    url = f"http://127.0.0.1:{args.port}/#about"
    if args.open and preview_ready(args.port):
        webbrowser.open(url)
        raise SystemExit(0)
    with ThreadingHTTPServer(("127.0.0.1", args.port), Preview) as server:
        assets = CONTENT / "Assets"
        website = WebsiteSelection(VAULT)
        prior = refresh(assets, website)
        Thread(target=watch, args=(assets, website, prior), daemon=True).start()
        print(f"本地预览 {url}", flush=True)
        if args.open:
            webbrowser.open(url)
        server.serve_forever()
