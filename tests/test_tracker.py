"""Following the tracker sheet, and extras going to Bulk, against a pretend Google Sheets.
Run: python -m unittest discover -s tests"""
import csv
import io
import json
import os
import re
import sys
import tempfile
import unittest
from urllib.parse import parse_qs, urlparse

from helpers import ROOT, collection
from test_app import CODE, App, FakeDrive, Sync as SyncTests, locked_files

sys.path.insert(0, os.path.join(ROOT, "tools"))
import lock_files  # noqa: E402

with open(os.path.join(ROOT, "source", "cards.json"), encoding="utf-8") as f:
    CARDS = json.load(f)["cards"]


def with_tracker(folder):
    locked_files(folder)
    lock_files.add("tracker", json.dumps({"id": "SHEET", "tabs": [[4, 2001], [9, 1148]], "base": {"9001": 1, "9002": 3}}).encode(), CODE, folder)


class Sheet:
    """Two tabs, as Google gives them; count(card, n, have) changes a row"""
    TABS = {"2001": 4, "1148": 9}

    def __init__(self):
        self.shut, self.said, self.asked, self.extra = False, {9001: (True, ""), 9002: (True, 3)}, 0, []

    def tab(self, gid):
        out = io.StringIO()
        w = csv.writer(out, lineterminator="\r\n")
        w.writerow(["Bella Sara  ·  Master Set"] + [""] * 9)
        w.writerow(["Every card, sticker and \"tattoo\", plus the Lily promo."] + [""] * 9)
        w.writerow(["Owned", "2"])
        w.writerow([])
        w.writerow(["Have", "#", "Name", "Type", "Condition", "Qty", "Value", "Source", "Notes"])
        for c in CARDS:
            if c[0] // 1000 == self.TABS[gid]:
                have, qty = self.said.get(c[0], (False, ""))[:2]
                w.writerow([str(have).upper(), c[1], c[2], c[3], "Lightly Played" if c[0] == 9010 else "Near Mint" if have else "", qty, "$1.00", "Sold", "one, two\nthree"])
        for r in self.extra if gid == "1148" else []:
            w.writerow(r)
        return out.getvalue()

    def handle(self, route):
        self.asked += 1
        u = urlparse(route.request.url)
        if self.shut or not u.path.startswith("/spreadsheets/d/SHEET/export"):
            return route.abort()
        route.fulfill(body=self.tab(parse_qs(u.query)["gid"][0]), content_type="text/csv; charset=utf-8", headers={"Access-Control-Allow-Origin": "*"})


class Follow(App):
    locked = staticmethod(with_tracker)

    def follow(self, sheet, setup=None, **more):
        def all_(c):
            c.route("https://docs.google.com/**", sheet.handle)
            c.route("https://www.google.com/generate_204", lambda r: r.fulfill(status=204))
            if setup:
                setup(c)
        return self.open(setup=all_, **more)

    def unlock(self, p):
        p.fill(".code-box input", CODE)
        p.click(".code-box button")
        p.wait_for_selector(".worth-value")

    def copies(self, p):
        return sorted(p.evaluate("bsv.store.db.items.map(x => [x.pid, x.place || '', x.qty, x.cond])"))

    def look(self, p):
        p.evaluate("() => bsv.tracker.check(true)")

    def test_counts_come_from_the_sheet(self):
        s = Sheet()
        p = self.follow(s)
        self.unlock(p)
        p.wait_for_function("bsv.tracker.useTracker && localStorage.getItem('bsv.tracker') && JSON.parse(localStorage.getItem('bsv.tracker')).last")
        # nothing's changed in the sheet since the collection was made: only the extras move
        self.look(p)
        self.assertEqual(sorted(x[0] for x in self.copies(p)), sorted([9001] + [9002] * len([x for x in self.copies(p) if x[0] == 9002])))
        self.assertEqual(sum(x[2] for x in self.copies(p)), 4)
        # a Qty of 4, a new card checked, one with only a Qty, and one lightly played
        s.said.update({9001: (True, 4), 9003: (True, ""), 9005: (False, 2), 9010: (True, 1), 4001: (True, "2")})
        self.look(p)
        got = [x for x in self.copies(p) if x[0] != 9002]
        self.assertEqual(got, [[4001, "", 1, "NM"], [4001, "Bulk", 1, "NM"], [9001, "", 1, "NM"], [9001, "Bulk", 3, "NM"], [9003, "", 1, "NM"], [9005, "", 1, "NM"], [9005, "Bulk", 1, "NM"], [9010, "", 1, "LP"]])
        # looked at again: nothing more happens
        self.look(p)
        self.assertEqual([x for x in self.copies(p) if x[0] != 9002], got)
        # fewer: Bulk goes first; unchecked: gone
        s.said.update({9001: (True, 2), 9003: (False, "")})
        self.look(p)
        self.assertEqual([x for x in self.copies(p) if x[0] in (9001, 9003)], [[9001, "", 1, "NM"], [9001, "Bulk", 1, "NM"]])

    def test_what_you_do_in_the_app_is_left_alone(self):
        s = Sheet()
        p = self.follow(s)
        self.unlock(p)
        self.look(p)
        p.evaluate("""() => { bsv.store.put('items', {id: 'mine', pid: 9020, cond: 'NM', qty: 1, paid: null, place: 'Box', note: '', added: '2026-12-27'});
          bsv.store.remove('items', bsv.store.db.items.filter(x => x.pid === 9001).map(x => x.id)); }""")
        s.said[9003] = (True, "")
        self.look(p)
        self.assertEqual([x[:3] for x in self.copies(p) if x[0] != 9002], [[9003, "", 1], [9020, "Box", 1]])
        # the sheet catching up with a card added here doesn't add it twice
        s.said[9020] = (True, "")
        self.look(p)
        self.assertEqual([x[:3] for x in self.copies(p) if x[0] == 9020], [[9020, "Box", 1]])
        # and one gone here already isn't added back when the sheet comes down
        s.said[9002] = (True, 2)
        p.evaluate("() => { bsv.store.remove('items', bsv.store.db.items.filter(x => x.pid === 9002).map(x => x.id)); }")
        self.look(p)
        self.assertEqual([x for x in self.copies(p) if x[0] == 9002], [])

    def test_a_shut_sheet_says_how_to_open_it(self):
        s = Sheet()
        s.shut = True
        p = self.follow(s)
        self.unlock(p)
        self.go(p, "#/settings", ".tracker-shut")
        self.assertIn("Anyone with the link", p.inner_text(".tracker-shut"))
        self.assertEqual(p.locator("a", has_text="Open the sheet").get_attribute("href"), "https://docs.google.com/spreadsheets/d/SHEET/edit")
        s.shut = False
        s.said[9003] = (True, "")
        p.locator("button", has_text="Read it now").click()
        p.wait_for_selector(".toast:has-text('From the tracker: 1 copy added')")
        self.assertEqual(p.locator(".tracker-shut").count(), 0)
        self.assertIn("Last read", p.inner_text("#main"))
        p.click(".toast button")
        self.assertEqual([x for x in self.copies(p) if x[0] == 9003], [])

    def test_a_lot_gone_at_once_is_asked_about(self):
        s = Sheet()
        s.said.update({i: (True, "") for i in range(9010, 9040)})
        p = self.follow(s)
        self.unlock(p)
        p.wait_for_function("bsv.store.db.items.length > 30")
        s.said = {}
        self.look(p)
        self.assertGreater(len(self.copies(p)), 30)
        self.go(p, "#/settings", "text=Take them out here too?")
        p.click("text=Keep them")
        self.look(p)
        self.assertGreater(len(self.copies(p)), 30)
        s.said.update({i: (True, "") for i in range(9010, 9040)})
        self.look(p)
        s.said = {}
        self.look(p)
        p.locator("button", has_text="Take them out").click()
        self.assertEqual([x[0] for x in self.copies(p) if 9010 <= x[0] < 9040], [])

    def test_a_broken_or_odd_tab_changes_nothing(self):
        s = Sheet()
        p = self.follow(s)
        self.unlock(p)
        self.look(p)
        was = self.copies(p)
        real, s.tab = s.tab, lambda gid: "<html>Sorry</html>" if gid == "1148" else ""
        self.look(p)
        self.assertEqual(self.copies(p), was)
        s.tab = real
        s.extra = [["TRUE", "99/55", "Nobody", "Regular", "", "2"]]
        self.look(p)
        self.assertEqual(self.copies(p), was)
        self.go(p, "#/settings", "text=match a card here")
        self.assertIn("Treasures 99/55 Nobody", p.inner_text("#main"))

    def test_not_following(self):
        s = Sheet()
        p = self.follow(s)
        self.unlock(p)
        self.look(p)
        self.go(p, "#/settings", "text=Stop following")
        p.click("text=Stop following")
        s.said[9003] = (True, "")
        n = s.asked
        self.look(p)
        self.assertEqual((s.asked, [x for x in self.copies(p) if x[0] == 9003]), (n, []))
        p.click("text=Follow the tracker")
        p.wait_for_function("bsv.store.db.items.some(x => x.pid === 9003)")

    def test_two_devices_dont_add_it_twice(self):
        s, drive = Sheet(), FakeDrive()

        def signed_in(c):
            c.add_init_script("""if (!localStorage.getItem('bsv.sync')) { localStorage.setItem('bsv.google.gdriveToken', JSON.stringify({token: 'tok', expiresAt: Date.now() + 36e5})); localStorage.setItem('bsv.sync', JSON.stringify({on: true})); }""")
            c.route("https://www.googleapis.com/**", drive.handle)
        a = self.follow(s, signed_in)
        self.unlock(a)
        a.evaluate("() => bsv.sync.syncNow()")
        b = self.follow(s, signed_in)
        b.evaluate("() => bsv.sync.syncNow()")
        b.wait_for_function("bsv.store.db.items.length > 0")
        s.said.update({9001: (True, 5), 9004: (True, 3)})
        for p in (a, b):      # (both look before either has told the other)
            self.look(p)
        for p in (a, b, a):
            p.evaluate("() => bsv.sync.syncNow()")
        want = [[9001, "", 1, "NM"], [9001, "Bulk", 4, "NM"], [9004, "", 1, "NM"], [9004, "Bulk", 2, "NM"]]
        for p in (a, b):
            self.assertEqual([x for x in self.copies(p) if x[0] != 9002], want)
        # one sold from Bulk on a; b hears of it, and the sheet doesn't put it back
        a.evaluate("() => { const c = bsv.store.db.items.find(x => x.pid === 9004 && x.place === 'Bulk'); bsv.store.put('items', Object.assign({}, c, {qty: 1})); }")
        a.evaluate("() => bsv.sync.syncNow()")
        b.evaluate("() => bsv.sync.syncNow()")
        self.look(b)
        self.assertEqual([x for x in self.copies(b) if x[0] == 9004], [[9004, "", 1, "NM"], [9004, "Bulk", 1, "NM"]])

    def test_your_real_tracker(self):
        """Every row of the real sheet (when it's on this computer) finds its card"""
        f = os.path.join(ROOT, "..", "work", "sheet.json")
        if not os.path.exists(f):
            self.skipTest("only where the real tracker is")
        with open(f) as h:
            tabs = json.load(h)
        p = self.open()
        n = 0
        for no, t in enumerate(tabs, 1):
            out = io.StringIO()
            w = csv.writer(out)
            w.writerows([[t["set"]], [t["intro"]], ["Owned", "1"], [], ["Have", "#", "Name", "Type", "Condition", "Qty", "Value", "Source"]])
            w.writerows([[str(bool(r["have"])).upper(), r["num"], r["name"], r["type"], r["cond"], r["qty"], r["value"], r["source"]] for r in t["rows"]])
            got = p.evaluate("""([no, text]) => { const rows = bsv.tracker.readTab(text), m = bsv.tracker.matchRows(rows, bsv.data.cardsOfSet(no));
              return [rows.length, new Set([...m.values()].map(p => p.id)).size, rows.filter(r => r.n).map(r => [m.get(r) && m.get(r).id, r.n]), rows.filter(r => m.get(r) && (m.get(r).number || '') !== r.num).length]; }""", [no, out.getvalue()])
            self.assertEqual((got[0], got[1], got[3]), (len(t["rows"]), len(t["rows"]), 0), t["set"])
            n += sum(1 for x in got[2])
        self.assertEqual(n, 129)   # (128 checked, and one with only a Qty)


class Bulk(App):
    def places(self, p, pid):
        return sorted(p.evaluate("pid => bsv.store.db.items.filter(x => x.pid === pid).map(x => [x.place || '', x.qty])", pid))

    def add(self, p, pid, more=0):
        self.go(p, "#/card/%d" % pid, ".price-big")
        p.locator(".btn-row button", has_text=re.compile("Add another|Add to collection")).first.click()
        for _ in range(more):
            p.click(".sheet [aria-label='One more']")

    def test_extras_already_there_go_once(self):
        p = self.open()
        p.evaluate("o => bsv.backup.takeFile(new File([JSON.stringify(o)], 'c.json'))", collection({9001: 3, 9002: 1, 9901: 4}))
        p.evaluate("() => { bsv.store.setSetting('bulkDone', ''); bsv.store.put('items', {id: 'b', pid: 9001, cond: 'LP', qty: 2, paid: 1, place: '', note: '', added: '2026-12-02'}); }")
        p.reload()
        p.wait_for_selector(".toast")
        self.assertIn("Moved 4 extra copies to Bulk", p.inner_text(".toast"))
        self.assertEqual((self.places(p, 9001), self.places(p, 9002), self.places(p, 9901)), ([["", 1], ["Bulk", 2], ["Bulk", 2]], [["", 1]], [["", 4]]))   # (packs stay)
        # moved out of Bulk by hand, a copy stays moved
        p.evaluate("() => { const c = bsv.store.db.items.find(x => x.pid === 9001 && x.place === 'Bulk'); bsv.store.put('items', Object.assign({}, c, {place: 'Trades'})); }")
        p.reload()
        p.wait_for_selector(".worth-value")
        p.wait_for_timeout(400)
        self.assertEqual(self.places(p, 9001), [["", 1], ["Bulk", 2], ["Trades", 2]])
        # shown on the collection, and one tap to see only those
        p.click(".worth-sub .link")
        self.assertEqual(p.locator(".tile").count(), 1)
        self.assertEqual(p.inner_text(".tile-bulk"), "Bulk")

    def test_adding_more_of_a_card(self):
        p = self.open()
        self.add(p, 9001, 2)
        self.assertIn("the other 2 go to Bulk", p.inner_text(".sheet"))
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(self.places(p, 9001), [["", 1], ["Bulk", 2]])
        self.assertIn("2 to Bulk", p.inner_text(".toast"))
        self.add(p, 9001)
        self.assertIn("this one goes to Bulk", p.inner_text(".sheet"))
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(self.places(p, 9001), [["", 1], ["Bulk", 3]])
        # somewhere else on purpose
        self.add(p, 9001)
        p.select_option(".sheet select[data-place]", label="+ Add a new place…")
        p.fill(".sheet .place-new input", "Trades")
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(self.places(p, 9001), [["", 1], ["Bulk", 3], ["Trades", 1]])
        # a pack is left alone
        self.add(p, 9901, 1)
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(self.places(p, 9901), [["Trades", 2]])

    def test_more_of_a_copy_you_have(self):
        p = self.open(start={9001: 1})
        self.go(p, "#/card/9001", ".rows")
        p.locator("button.row", has_text="No place set").click()
        p.click(".sheet [aria-label='One more']")
        p.click(".sheet [aria-label='One more']")
        self.assertIn("The 2 extra ones go to Bulk", p.inner_text(".sheet"))
        p.locator(".sheet button", has_text="Save").click()
        self.assertEqual(self.places(p, 9001), [["", 1], ["Bulk", 2]])
        p.click(".toast button")
        self.assertEqual(self.places(p, 9001), [["", 1]])

    def test_turned_off(self):
        p = self.open()
        self.go(p, "#/settings", "text=Extra copies")
        p.click("text=Stay where I add them")
        self.add(p, 9001, 2)
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(self.places(p, 9001), [["", 3]])
        self.go(p, "#/settings", "text=Extra copies")
        p.click("text=Go to Bulk")
        p.click("text=Move 2 extra copies to Bulk")
        self.assertEqual(self.places(p, 9001), [["", 1], ["Bulk", 2]])


del App, SyncTests   # (their own tests are in test_app.py)

if __name__ == "__main__":
    unittest.main()
