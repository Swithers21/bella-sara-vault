"""Opens the app in a real browser from a copy on this computer, with made-up pictures (never the real ones)."""
import base64
import functools
import http.server
import json
import os
import shutil
import struct
import tempfile
import threading

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


# (two tiny plain pictures, blue and red, for cards)
BLUE = base64.b64decode("UklGRlYAAABXRUJQVlA4IEoAAABwBACdASo8AFwAPu12t1WppyUjIWgBMB2JaQDVboAACzIkSJEmkabNqPrfQAD+pNf9fAFP2f/iguCkkhpSIcTSo0iAYUpRgAAAAA==")
RED = base64.b64decode("UklGRlAAAABXRUJQVlA4IEQAAAAQBACdASo8AFwAPu12t1YppyUjoWgBMB2JaQAACzIkSJElBCRIkSIAAAD+5fo//q77H/PV+X960XPlRO7SN1FYAAAAAA==")


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


def site(listings=None, locked=None):
    """A copy of the app served on a free port: (address, stop). With eBay listings, in data/listings.json's layout, and
    locked files (locked(folder) puts them there), if given; never the real ones"""
    root = tempfile.mkdtemp(prefix="bsv-")
    at = os.path.join(root, "site")
    shutil.copytree(ROOT, at, ignore=shutil.ignore_patterns("tests", "tools", "source", "locked", ".git", ".github"))
    if locked:
        locked(os.path.join(at, "locked"))
    with open(os.path.join(at, "data", "version.json")) as f:
        v = {"catalog": json.load(f)["catalog"]}
    if listings:
        with open(os.path.join(at, "data", "listings.json"), "w", encoding="utf-8") as f:
            json.dump(listings, f)
        v["listings"] = "test"
    with open(os.path.join(at, "data", "version.json"), "w") as f:
        json.dump(v, f)
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=at))
    threading.Thread(target=s.serve_forever, daemon=True).start()

    def stop():
        s.shutdown()
        s.server_close()
        shutil.rmtree(root, ignore_errors=True)
    return "http://127.0.0.1:%d/" % s.server_port, stop


def picture_file(path, pics):
    """A picture file like the real one: pics is [(card id, webp bytes, similar?)]"""
    index, body = [], b""
    for pid, blob, sim in pics:
        index.append([pid, len(body), len(blob), 1 if sim else 0])
        body += blob
    head = json.dumps({"v": 1, "pics": index}).encode()
    with open(path, "wb") as f:
        f.write(b"BSVPICS1" + struct.pack("<I", len(head)) + head + body)


def collection(cards, **more):
    """A collection file: cards is {card id: how many}"""
    items = [{"id": "start-%d" % p, "pid": p, "cond": "NM", "qty": q, "paid": None, "place": "", "note": "", "added": "2026-12-01T12:00:00.000Z", "mod": 1} for p, q in cards.items()]
    return {"app": "Bella Sara Vault", "format": 1, "stores": dict({"items": items}, **more)}


def launch(pw):
    exe = os.environ.get("CHROME") or ("/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None)
    return pw.chromium.launch(executable_path=exe)
