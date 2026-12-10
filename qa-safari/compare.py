"""Exercise Safari.app and MobileSafari with Apple's native WebDriver."""

import base64, functools, hashlib, io, json, subprocess, sys, tarfile, tempfile, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from framing import check_results

mobile = sys.argv[1] == "iphone"
root = Path.cwd()
out = root / "safari-results"
out.mkdir(exist_ok=True)
temp = Path(tempfile.mkdtemp())
baseline = "d150c0525e69e12aa8c856c4e1f18024cf5fde01"
with tarfile.open(
    fileobj=io.BytesIO(subprocess.check_output(["git", "archive", baseline, "public"]))
) as archive:
    archive.extractall(temp, filter="data")
preview = temp / "public"
for a, b in [
    ("about.css", "about-review.css"),
    ("about.js", "about-review.js"),
    ("services.css", "services-review.css"),
]:
    (preview / a).rename(preview / b)
subprocess.run(
    ["patch", "-s", "-p1", "-i", str(root / "qa-safari/preview.patch")],
    check=True,
    cwd=preview,
)
for name, digest in json.loads(
    (root / "qa-safari/approved-hashes.json").read_text()
).items():
    assert hashlib.sha256((preview / name).read_bytes()).hexdigest() == digest, name


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(
    ("127.0.0.1", 8131), functools.partial(Quiet, directory=str(preview))
)
threading.Thread(target=server.serve_forever, daemon=True).start()


def cmd(*args):
    return subprocess.check_output(args, text=True).strip()


print("macOS:", cmd("sw_vers", "-productVersion"), flush=True)
print(cmd("safaridriver", "--version"), flush=True)
subprocess.run(["sudo", "safaridriver", "--enable"], check=True)
caps = {
    "browserName": "Safari",
    "pageLoadStrategy": "normal",
    "platformName": "iOS" if mobile else "macOS",
}


def start_driver():
    log = open(out / "driver.log", "a")
    return subprocess.Popen(
        ["safaridriver", "-p", "4444"], stdout=log, stderr=subprocess.STDOUT
    )


proc = start_driver()
if mobile:
    devices = json.loads(cmd("xcrun", "simctl", "list", "-j", "devices", "available"))[
        "devices"
    ]
    sdk = cmd("xcrun", "--sdk", "iphonesimulator", "--show-sdk-version")
    choices = sorted(
        [
            (runtime, d["name"], d["udid"])
            for runtime, rows in devices.items()
            if "iOS" in runtime
            for d in rows
            if d["name"].startswith("iPhone") and d.get("isAvailable", True)
        ],
        key=lambda x: (
            x[0].endswith("iOS-" + sdk.replace(".", "-")),
            [int(n) for n in x[0].split("iOS-")[-1].split("-")],
            "Pro" in x[1] and "Max" not in x[1],
            x[1],
        ),
        reverse=True,
    )
    if not choices:
        raise RuntimeError("No iPhone simulator runtime is installed.")
    runtime, model, udid = choices[0]
    print("Booting", model, runtime, "with iPhone Simulator SDK", sdk, flush=True)
    subprocess.run(
        ["xcrun", "simctl", "bootstatus", udid, "-b"],
        check=True,
        timeout=600,
    )
    caps.update({"safari:useSimulator": True, "safari:deviceUDID": udid})


def wd(method, route, payload=None):
    req = Request(
        "http://127.0.0.1:4444" + route,
        method=method,
        data=None if payload is None else json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urlopen(req, timeout=97) as res:
            return json.load(res)["value"]
    except HTTPError as e:
        raise RuntimeError(e.read().decode()[:1200]) from e


session = None
try:
    try:
        for i in range(120):
            if proc.poll() is not None:
                print("Restarting SafariDriver after exit", proc.returncode, flush=True)
                proc = start_driver()
            try:
                wd("GET", "/status")
                break
            except OSError:
                time.sleep(1)
        session = wd("POST", "/session", {"capabilities": {"alwaysMatch": caps}})
    except (OSError, RuntimeError) as error:
        if not mobile:
            raise
        print("SafariDriver unavailable:", str(error)[:350], flush=True)
        from simulator import compare_in_mobile_safari

        compare_in_mobile_safari(udid, preview, out)
        sys.exit(0)
    sid = "/session/" + session["sessionId"]
    print("Session:", session["capabilities"], flush=True)
    wd("POST", sid + "/timeouts", {"script": 75000, "pageLoad": 60000})
    if not mobile:
        print(
            "Safari window:",
            wd("POST", sid + "/window/rect", {"width": 1440, "height": 900}),
            flush=True,
        )

    def js(s, *args):
        return wd("POST", sid + "/execute/sync", {"script": s, "args": list(args)})

    script = (root / "qa-safari/measure.js").read_text()
    results = {}
    for f in sorted(preview.glob("*.html")):
        stem = f.stem
        urls = {
            "approved": "http://127.0.0.1:8131/" + f.name,
            "live": "https://mettestlab.com/"
            + ({"index": "", "404": "safari-photo-check-absent"}.get(stem, stem)),
        }
        results[stem] = {}
        for key, url in urls.items():
            wd("POST", sid + "/url", {"url": url})
            if not js("return !!document.querySelector('footer.footer')"):
                raise ValueError(
                    "Site unavailable at "
                    + url
                    + ": "
                    + str(js("return document.title"))
                )
            val = wd("POST", sid + "/execute/async", {"script": script, "args": []})
            if "error" in val:
                raise ValueError(f"{url}: {val}")
            results[stem][key] = val
            samples = {
                "process": [".opening figure", "#workflow figure"],
                "about": [".leader-photo", ".about-film .about-story-media"],
                "industries": [".sector:not([hidden]) .viewport"],
                "services": [".svc-detail-media"],
                "induction-hardening": [".svc-detail-media"],
            }.get(stem, [])
            for n, sel in enumerate(samples):
                wd(
                    "POST",
                    sid + "/execute/async",
                    {
                        "script": "const [s,cb]=arguments;const e=document.querySelector(s);e.scrollIntoView({block:'center',behavior:'instant'});setTimeout(cb,350);",
                        "args": [sel],
                    },
                )
                obj = wd(
                    "POST", sid + "/element", {"using": "css selector", "value": sel}
                )
                elem = next(iter(obj.values()))
                data = wd("GET", sid + "/element/" + elem + "/screenshot")
                (out / f"{stem}-{n}-{key}.png").write_bytes(base64.b64decode(data))
        with (out / "measurements.json").open("w") as fp:
            json.dump(results, fp)
        a, b = results[stem]["approved"], results[stem]["live"]
        print(
            stem, len(a["views"]), "photo states;", a["window"], b["window"], flush=True
        )
    check_results(results, out)
finally:
    if session:
        wd("DELETE", "/session/" + session["sessionId"])
    proc.terminate()
    server.shutdown()
