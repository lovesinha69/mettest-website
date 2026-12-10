"""Run layout probes inside MobileSafari without a WebDriver session.

Serve production response bodies over loopback so a test-only reporter can
measure them. Fetch all referenced production assets from the public host.
Also capture the original public and preview pages directly in MobileSafari.
"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import queue
import subprocess
import threading
import time
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen
from framing import check_results


def compare_in_mobile_safari(udid, preview, out):
    repo = Path.cwd()
    base = "https://mettestlab.com"
    pages = sorted(preview.glob("*.html"))
    observations = queue.Queue()
    cache = {}
    measure = (repo / "qa-safari/measure.js").read_text()
    reporter = """;addEventListener('load',()=>{(function(){%s})(async result=>{
      const data={route:location.pathname,result,ua:navigator.userAgent};
      await fetch('/report',{method:'POST',body:JSON.stringify(data)});
    })},{once:true});""" % measure

    def fetch(url):
        if url not in cache:
            p = subprocess.run(
                ["curl", "-LsS", "--retry", "2", "--max-time", "35", url],
                capture_output=True,
                check=True,
            )
            cache[url] = p.stdout
        return cache[url]

    class Reporter(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            route = unquote(urlsplit(self.path).path)
            try:
                _, side, name = route.split("/", 2)
                if (
                    side not in ("approved", "live")
                    or not name
                    or name.startswith("/")
                    or ".." in name.split("/")
                ):
                    raise ValueError(route)
                if side == "approved":
                    path = (preview / name).resolve()
                    if not path.is_relative_to(preview) or not path.is_file():
                        raise ValueError(route)
                    body = path.read_bytes()
                else:
                    remote = name
                    if name.endswith(".html"):
                        stem = name[:-5]
                        remote = {"index": "", "404": "safari-test-absent-page"}.get(
                            stem, stem
                        )
                    body = fetch(base + "/" + remote)
                if name.endswith(".html"):
                    if b'<footer class="footer">' not in body:
                        raise ValueError("Unexpected page: " + route)
                    body = body.replace(
                        b"</body>",
                        ("<script>" + reporter + "</script></body>").encode(),
                    )
                mime = mimetypes.guess_type(name)[0] or "application/octet-stream"
                self.send_response(200)
                self.send_header("Content-Type", mime)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except (FileNotFoundError, ValueError) as error:
                print("Missing test resource", route, str(error), flush=True)
                self.send_error(404)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def do_POST(self):
            if self.path != "/report":
                self.send_error(404)
                return
            size = int(self.headers["Content-Length"])
            if size > 500000:
                self.send_error(413)
                return
            result = json.loads(self.rfile.read(size))
            self.send_response(204)
            self.end_headers()
            observations.put(result)

    server = ThreadingHTTPServer(("127.0.0.1", 8132), Reporter)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def navigate(url):
        subprocess.run(["xcrun", "simctl", "openurl", udid, url], check=True)

    results = {}
    try:
        with urlopen("http://127.0.0.1:8132/approved/404.html", timeout=10) as page:
            if reporter.encode() not in page.read():
                raise RuntimeError(
                    "The approved preview could not load the photo check."
                )
        for f in pages:
            results[f.stem] = {}
            for side in ("approved", "live"):
                route = "/" + side + "/" + f.name
                print("Opening", route, flush=True)
                navigate("http://127.0.0.1:8132" + route)
                # A just-booted simulator may take a while to launch Safari.
                try:
                    entry = observations.get(timeout=85)
                except queue.Empty as error:
                    subprocess.run(
                        [
                            "xcrun",
                            "simctl",
                            "io",
                            udid,
                            "screenshot",
                            str(out / "last-page.png"),
                        ]
                    )
                    raise RuntimeError(
                        "Mobile Safari did not finish measuring " + route
                    ) from error
                assert (
                    entry["route"] == route
                    and "iPhone" in entry["ua"]
                    and "Safari/" in entry["ua"]
                ), entry
                val = entry["result"]
                if "error" in val:
                    raise RuntimeError((route, val))
                results[f.stem][side] = val
            b = results[f.stem]["live"]
            (out / "measurements.json").write_text(json.dumps(results))
            print(f.stem, len(b["views"]), "states;", b["window"], flush=True)
        for page, anchor in [("process", "workflow"), ("about", "leadership")]:
            for side, url in [
                ("approved", "http://127.0.0.1:8131/" + page + ".html"),
                ("live", base + "/" + page),
            ]:
                navigate(url + "#" + anchor)
                time.sleep(4)
                subprocess.run(
                    [
                        "xcrun",
                        "simctl",
                        "io",
                        udid,
                        "screenshot",
                        str(out / f"{page}-screen-{side}.png"),
                    ],
                    check=True,
                )
        check_results(results, out)
    finally:
        server.shutdown()
