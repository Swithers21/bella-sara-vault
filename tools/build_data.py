#!/usr/bin/env python3
"""The app's data files, in data/, from source/ (and listings.json from update_ebay.py, when eBay is connected):
  catalog.json   the sets, every card and extra with its value and where that's from, and every other product
  listings.json  what's for sale on eBay right now (only when eBay is connected)
  version.json   what's in this version of each file, so the app fetches one only when it changes
Run: python tools/build_data.py [out folder]
"""
import hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")


def load(name):
    with open(os.path.join(ROOT, "source", name), encoding="utf-8") as f:
        return json.load(f)


def build(cards, products):
    types = []
    rows = []
    for pid, num, name, kind, value, src, detail, note in cards["cards"]:
        if kind not in types:
            types.append(kind)
        rows.append([pid, num, name, types.index(kind), value, src[:1], detail, note])
    ids = [r[0] for r in rows] + [p[0] for p in products]
    if len(ids) != len(set(ids)):
        raise SystemExit("Two items share a number")
    return {"valued": cards["valued"], "sets": cards["sets"], "types": types, "cards": rows, "products": products}


def write(out, catalog, listings=None):
    os.makedirs(out, exist_ok=True)
    version = {}
    for name, d in (("catalog", catalog), ("listings", listings)):
        path = os.path.join(out, name + ".json")
        if d is None:
            if os.path.exists(path):
                os.remove(path)
            continue
        text = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        version[name] = hashlib.sha256(text.encode()).hexdigest()[:12]
    with open(os.path.join(out, "version.json"), "w", encoding="utf-8") as f:
        json.dump(version, f)
    return version


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data")
    live = os.path.join(ROOT, "work", "listings.json")
    listings = json.load(open(live, encoding="utf-8")) if os.path.exists(live) else None
    v = write(out, build(load("cards.json"), load("products.json")), listings)
    print("Built", v)
