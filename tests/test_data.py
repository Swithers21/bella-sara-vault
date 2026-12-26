"""The card data, and sorting eBay's listings into sets and cards, against a pretend eBay.
Run: python -m unittest discover -s tests"""
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_data  # noqa: E402
import from_tracker  # noqa: E402
import update_ebay  # noqa: E402

CARDS, PRODUCTS = build_data.load("cards.json"), build_data.load("products.json")
NAME = {c[0]: (c[1], c[2], c[3]) for c in CARDS["cards"]}


class Data(unittest.TestCase):
    def test_every_set_and_card_is_there_once(self):
        self.assertEqual(len(CARDS["sets"]), 21)
        self.assertEqual(len(CARDS["cards"]), 2420)
        ids = [c[0] for c in CARDS["cards"]] + [p[0] for p in PRODUCTS]
        self.assertEqual(len(ids), len(set(ids)))
        for c in CARDS["cards"]:
            self.assertTrue(1 <= c[0] // 1000 <= 21 and c[2], c)
            self.assertIn(c[5], ("Sold", "Listed", "Estimate", ""), c)
            self.assertEqual(c[4] is None, c[5] == "", c)

    def test_the_built_data_is_up_to_date(self):
        with tempfile.TemporaryDirectory() as d:
            build_data.write(d, build_data.build(CARDS, PRODUCTS))
            with open(os.path.join(d, "catalog.json")) as a, open(os.path.join(ROOT, "data", "catalog.json")) as b:
                self.assertEqual(a.read(), b.read(), "run python tools/build_data.py")

    def test_a_new_copy_of_the_tracker_keeps_every_cards_number(self):
        tracker = [{"set": s[1], "rows": [{"num": c[1], "name": c[2], "type": c[3], "value": "$9.00", "source": "Sold", "detail": "Sold: 1 eBay sale", "notes": ""} for c in CARDS["cards"] if c[0] // 1000 == s[0]]}
                   for s in CARDS["sets"]]
        tracker[8]["rows"].insert(3, {"num": "P99", "name": "Brand New", "type": "Promo", "value": "$5.00", "source": "Listed", "detail": "", "notes": ""})
        new = from_tracker.build(tracker, "2027-01-01", CARDS)
        was, now = NAME, {c[0]: (c[1], c[2], c[3]) for c in new["cards"]}
        self.assertEqual({k: v for k, v in now.items() if k in was}, was)
        self.assertEqual([v for k, v in now.items() if k not in was], [("P99", "Brand New", "Promo")])

    def test_nothing_private_is_in_the_public_files(self):
        for folder, _, files in os.walk(ROOT):
            if ".git" in folder.split(os.sep) or "__pycache__" in folder:
                continue
            for f in files:
                self.assertFalse(f.endswith((".bsvpics", ".webp", ".jpg", ".pdf")) or "collection" in f.lower() or "backup" in f.lower() and f.endswith(".json"), f)


def item(n, title, price=1.0, ship=None, auction=False, ends=None, cur="USD"):
    it = {"itemId": "v1|%d|0" % n, "title": title, "price": {"value": str(price), "currency": cur}, "itemWebUrl": "https://www.ebay.com/itm/%d?hash=x" % n, "image": {"imageUrl": "https://i.ebayimg.com/%d.jpg" % n},
          "condition": "New", "buyingOptions": ["AUCTION"] if auction else ["FIXED_PRICE"]}
    if ship is not None:
        it["shippingOptions"] = [{"shippingCost": {"value": str(ship), "currency": "USD"}}]
    if auction:
        it.update(currentBidPrice={"value": str(price), "currency": "USD"}, bidCount=2, itemEndDate=ends)
        it.pop("price")
    return it


class Ebay(unittest.TestCase):
    def cards_of(self, title):
        m = update_ebay.matcher(CARDS, PRODUCTS)
        return [[NAME.get(i) or next((p[2], p[4]) for p in PRODUCTS if p[0] == i) for i in m(no, title)] for no in update_ebay.sets_of(title)]

    def test_what_a_listing_is_for(self):
        for title, want in (
                ("Bella Sara Treasures 4/55 Bella", [[("4/55", "Bella", "Regular")]]),
                ("Bella Sara Treasures Mikiko foil card", [[("S30/55", "Mikiko", "Shiny")]]),
                ("Bella Sara Ancient Lights Naiad", [[("39/55", "Naiad", "Rare")]]),
                ("Bella Sara Bella's Ball 1x pack Fiona", [[("pack", "Fiona cover")]]),
                ("Bella Sara First Series Booster Box sealed 36 packs", [[("box", "")]]),
                ("Bella Sara Trading cards lot of 50 Treasures", [[]]),
                ("Bella Sara horse cards YOU PICK Northern Lights Bella", [[]]),
                ("Bella Sara book Fiona's Fall", [])):
            self.assertEqual(self.cards_of(title), want, title)

    def test_from_ebay_to_the_app(self):
        asked = []
        items = [item(i, "Bella Sara Royalty card number %d" % i, 1 + i / 100) for i in range(230)]
        items += [item(900, "Bella Sara Treasures 4/55 Bella", 2, 0), item(901, "Bella Sara Treasures Mikiko shiny", 9, 1.5, True, "2027-01-02T00:00:00Z"), item(902, "Bella Sara plush horse", 12),
                  item(903, "Some other horse", 1), item(904, "Bella Sara Treasures 5/55", 3, cur="GBP")]

        class H(http.server.BaseHTTPRequestHandler):
            def reply(self, d, code=200):
                b = json.dumps(d).encode()
                self.send_response(code)
                self.send_header("Content-Length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)

            def do_POST(self):
                asked.append((self.headers["Authorization"], self.rfile.read(int(self.headers["Content-Length"])).decode()))
                self.reply({"access_token": "tok"})

            def do_GET(self):
                from urllib.parse import parse_qs, urlparse
                q = parse_qs(urlparse(self.path).query)
                asked.append((self.headers["Authorization"], self.headers["X-EBAY-C-MARKETPLACE-ID"], q["q"][0], int(q["offset"][0])))
                at, n = int(q["offset"][0]), int(q["limit"][0])
                self.reply({"total": len(items), "itemSummaries": items[at:at + n]})

            def log_message(self, *a):
                pass
        s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=s.serve_forever, daemon=True).start()
        self.addCleanup(s.server_close)
        self.addCleanup(s.shutdown)
        was, update_ebay.API = update_ebay.API, "http://127.0.0.1:%d" % s.server_port
        self.addCleanup(setattr, update_ebay, "API", was)
        found = update_ebay.everything(update_ebay.token("id", "secret"))
        self.assertEqual(asked[0][0], "Basic aWQ6c2VjcmV0")
        self.assertIn("client_credentials", asked[0][1])
        self.assertEqual([a for a in asked[1:]], [("Bearer tok", "EBAY_US", "bella sara", 0), ("Bearer tok", "EBAY_US", "bella sara", 200)])
        d = update_ebay.sort_out(found, CARDS, PRODUCTS, datetime(2026, 12, 26, 12, tzinfo=timezone.utc))
        self.assertEqual(d["at"], "2026-12-26T12:00:00Z")
        self.assertEqual({k: len(v) for k, v in d["sets"].items()}, {"0": 1, "9": 2, "10": 230})
        self.assertEqual(d["sets"]["9"][0], {"id": "900", "t": "Bella Sara Treasures 4/55 Bella", "p": 2.0, "u": "https://www.ebay.com/itm/900", "s": 0.0, "i": "https://i.ebayimg.com/900.jpg", "c": "New", "m": [9004]})
        self.assertEqual([d["sets"]["9"][1][k] for k in "apsne"], [1, 9.0, 1.5, 2, "2027-01-02T00:00:00Z"])

    def test_without_keys_it_does_nothing(self):
        live = os.path.join(ROOT, "work", "listings.json")
        before = os.path.getmtime(live) if os.path.exists(live) else None
        env = {k: v for k, v in os.environ.items() if not k.startswith("EBAY_")}
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "update_ebay.py")], env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("isn't connected", r.stdout)
        self.assertEqual(os.path.getmtime(live) if os.path.exists(live) else None, before)


if __name__ == "__main__":
    unittest.main()
