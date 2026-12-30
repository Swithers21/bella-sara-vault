"""The app in a real browser: the collection and what it's worth, the sets and their binders, themes and wallpaper, the
shop's links, the hunt, pictures and backups, sync between devices, and working offline.
Run: python -m unittest discover -s tests"""
import json
import os
import re
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

from helpers import BLUE, RED, ROOT, collection, launch, picture_file, site

import sys
sys.path.insert(0, os.path.join(ROOT, "tools"))
import lock_files  # noqa: E402

PHONE, DUO, PC = (393, 852), (673, 957), (1440, 900)


class App(unittest.TestCase):
    listings = locked = None

    @classmethod
    def setUpClass(cls):
        cls.url, cls.stop = site(cls.listings, cls.locked)
        cls.pw = sync_playwright().start()
        cls.browser = launch(cls.pw)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.stop()

    def open(self, size=PHONE, start=None, helper=False, setup=None, **ctx):
        """The app on a new device; helper: with its offline helper running (needed for card pictures)"""
        c = self.browser.new_context(viewport={"width": size[0], "height": size[1]}, service_workers="allow" if helper else "block", reduced_motion="reduce", **ctx)
        self.addCleanup(c.close)
        if setup:
            setup(c)
        p = c.new_page()
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" and "ERR_" not in m.text else None)
        self.addCleanup(lambda: self.assertEqual(errors, []))
        p.goto(self.url)
        p.wait_for_function("window.bsv && bsv.store.db.loaded && bsv.data.info.ready", timeout=20000)
        if helper:
            p.wait_for_function("navigator.serviceWorker.controller", timeout=20000)
        if start:
            p.evaluate("o => bsv.backup.takeFile(new File([JSON.stringify(o)], 'c.json'))", collection(start) if "stores" not in start else start)
        return p

    def go(self, p, where, wait=None):
        p.evaluate("h => { location.hash = h; }", where)
        if wait:
            p.wait_for_selector(wait)
        p.wait_for_timeout(60)

    def write(self, path, data):
        with open(path, "wb") as f:
            f.write(data)

    def db(self, p, what):
        return p.evaluate("bsv.store.db." + what)


class Collection(App):
    def test_adding_a_card_and_what_its_worth(self):
        p = self.open()
        self.go(p, "#/add", ".search input")
        p.fill(".search input", "mikiko treasures shiny")
        p.locator(".tile").first.click()
        self.assertIn("S30/55", p.inner_text(".sheet"))
        p.click(".sheet >> text=Lightly Played")
        p.click(".sheet [aria-label='One more']")
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(p.evaluate("bsv.store.db.items.map(x => [bsv.data.productNow(x.pid).name, x.cond, x.qty, x.place])"), [["Mikiko", "LP", 1, ""], ["Mikiko", "LP", 1, "Bulk"]])
        value = p.evaluate("bsv.data.priceOf(bsv.data.productNow(bsv.store.db.items[0].pid)).m")
        self.go(p, "#/cards", ".worth-value")
        self.assertEqual(p.inner_text(".worth-value"), "$%.2f" % round(value * .8 * 2, 2))
        # it's still there after closing the app
        p.reload()
        p.wait_for_selector(".worth-value")
        self.assertEqual(p.inner_text(".worth-value"), "$%.2f" % round(value * .8 * 2, 2))

    def test_your_own_value_counts_everywhere(self):
        p = self.open(start={9004: 1})
        self.go(p, "#/card/9004", ".price-big")
        p.click("text=Set your own value")
        p.fill(".sheet input", "12.5")
        p.locator(".sheet button", has_text="Save").click()
        self.assertEqual(p.inner_text(".price-big"), "$12.50")
        self.go(p, "#/value/top", ".row")
        self.assertIn("$12.50", p.inner_text(".row"))
        self.go(p, "#/cards", ".worth-value")
        self.assertEqual(p.inner_text(".worth-value"), "$12.50")
        self.go(p, "#/card/9004", ".price-big")
        p.click("text=Change your value")
        p.click("text=Use the tracker's")
        self.assertEqual(p.inner_text(".price-big"), "$1.00")

    def test_the_value_line(self):
        p = self.open(start={9004: 1, 4008: 2})
        self.go(p, "#/value", ".value-first")
        p.evaluate("""() => { const w = {}; for (let i = 1; i < 40; i++) { const d = new Date(Date.now() - i * 864e5); w[d.toISOString().slice(0, 10)] = 20 + i; } bsv.store.takeInWorth(w); }""")
        self.go(p, "#/value/time", ".value-line")
        self.assertIn("cards you added", p.inner_text("#main"))
        p.click("text=Show the numbers")
        self.assertGreater(p.locator(".value-table tbody tr").count(), 30)
        self.go(p, "#/value/sets", ".set-value")
        self.assertEqual(p.locator(".set-value").count(), 21)

    def test_moving_a_copy_and_removing_it(self):
        p = self.open(start={9004: 3})
        self.go(p, "#/card/9004", ".copies-move")
        p.click(".copies-move")
        p.click(".move-sheet [aria-label='One fewer']")
        p.select_option(".move-sheet select[data-place]", label="+ Add a new place…")
        p.fill(".move-sheet .place-new input", "Treasures binder")
        p.locator(".move-sheet .place-new button", has_text="Done").click()
        p.locator(".move-sheet .btn-block").click()
        self.assertEqual(sorted(p.evaluate("bsv.store.db.items.map(x => [x.place, x.qty])")), [["", 1], ["Treasures binder", 2]])


class Sets(App):
    def test_every_set_is_there_with_its_progress(self):
        p = self.open(start={9001: 1, 9002: 2, 4001: 1})
        self.go(p, "#/sets", ".set-grid")
        self.assertEqual(p.locator(".set-grid .set-tile").count(), 21)
        self.assertEqual(p.locator(".set-now .set-tile b").all_inner_texts(), ["Treasures", "Ancient Lights"])   # (the nearest to finished first)
        self.assertIn("2/136", p.locator(".set-now .set-tile", has_text="Treasures").inner_text())
        self.assertIn("3 of 2,420", p.inner_text(".worth"))

    def test_checking_cards_off(self):
        p = self.open()
        self.go(p, "#/set/s10", ".pocket")
        p.click(".check-btn")
        p.locator(".pocket").nth(0).click()
        p.locator(".pocket").nth(2).click()
        self.assertEqual(sorted(p.evaluate("bsv.store.db.items.map(x => [x.pid, x.cond, x.qty])")), [[10001, "NM", 1], [10003, "NM", 1]])
        self.assertEqual(p.inner_text(".set-hero-n").split(), ["2", "of", "135"])
        p.locator(".pocket").nth(0).click()
        self.assertEqual(p.evaluate("bsv.store.db.items.map(x => x.pid)"), [10003])
        p.click(".toast button")   # (undo)
        self.assertEqual(p.inner_text(".set-hero-n").split(), ["2", "of", "135"])
        # done: a tap opens the card again
        p.click(".check-btn")
        p.locator(".pocket").nth(1).click()
        p.wait_for_selector(".price-big")

    def test_leaving_out_shinies_and_extras(self):
        p = self.open()
        self.go(p, "#/set/s9", ".pocket")
        total = lambda: int(p.inner_text(".set-hero-n").split()[-1])
        every = total()
        p.locator(".chip-part", has_text="Shinies").click()
        some = total()
        self.assertLess(some, every)
        p.locator(".chip-part", has_text="Promos").click()
        p.locator(".chip-part", has_text="Extras").click()
        self.assertEqual(total(), p.evaluate("bsv.data.cardsOfSet(9).filter(p => p.part === 'card').length"))
        p.reload()
        p.wait_for_selector(".pocket")
        self.assertEqual(p.locator(".chip-part[aria-pressed=false]").count(), 3)
        p.locator(".chip-part", has_text="Shinies").click()
        self.assertGreater(total(), 55)

    def test_flipping_the_binder(self):
        p = self.open(DUO, start={9001: 1})
        self.go(p, "#/set/s9", ".pocket")
        p.click("text=Flip binder")
        p.wait_for_selector(".spread")
        at = lambda: p.inner_text(".flip-at")
        sides = lambda: p.evaluate("[...document.querySelectorAll('.spread > .fside')].map(s => s.classList.contains('cover-in') ? 'cover' : s.querySelectorAll('.pocket').length)")
        self.assertEqual((at(), sides()), ("Inside cover and page 1", ["cover", 9]))
        self.assertTrue(p.locator("[aria-label='Turn back a page']").is_disabled())
        p.click(".flip-next")
        p.wait_for_function("document.querySelector('.flip-at').innerText === 'Pages 2 and 3'")
        self.assertEqual(sides(), [9, 9])
        p.keyboard.press("ArrowRight")
        p.wait_for_function("document.querySelector('.flip-at').innerText === 'Pages 4 and 5'")
        p.keyboard.press("ArrowLeft")
        p.wait_for_function("document.querySelector('.flip-at').innerText === 'Pages 2 and 3'")
        # the binder is the set's color, and stays open flipped next time
        self.assertEqual(p.evaluate("getComputedStyle(document.querySelector('.spread')).outlineColor"), "rgb(23, 101, 138)")
        self.assertEqual(p.evaluate("bsv.store.db.lists.map(l => [l.id, l.view])"), [["s9", "flip"]])
        # a card up close, then the next one
        p.locator(".fpage .pocket").first.click()
        self.assertIn("Up close", p.locator(".fpage .pocket").first.get_attribute("aria-label"))
        first = p.inner_text(".zoom-text b")
        p.click(".zoom [aria-label*='ext']")
        self.assertNotEqual(p.inner_text(".zoom-text b"), first)

    def test_checking_off_while_flipping(self):
        p = self.open(DUO)
        self.go(p, "#/set/s9", ".pocket")
        p.click("text=Flip binder")
        p.click(".check-btn")
        p.locator(".fpage .pocket").nth(1).click()
        self.assertEqual(p.evaluate("bsv.store.db.items.map(x => x.pid)"), [9002])
        self.assertEqual(p.locator(".fpage .pocket[aria-pressed=true]").count(), 1)

    def test_binder_layout_pack_art_and_colors(self):
        p = self.open(DUO)
        self.go(p, "#/set/s9", ".pocket")
        p.click("[aria-label='Binder layout']")
        p.locator(".sheet .chip", has_text="12").click()
        p.click(".sheet >> text=Arrange the pockets")
        p.wait_for_selector(".arrange-bar")
        p.click("[aria-label='Add pack art or an empty spot']")
        p.locator(".arrange-bar button", has_text="Pack art").click()
        p.locator(".pack-pick .pocket").first.click()
        p.locator(".pocket").nth(0).click()
        self.assertEqual(p.locator(".page").first.locator(".pocket").count(), 12)
        self.assertTrue(p.locator(".pocket").first.evaluate("e => e.classList.contains('pocket-pack')"))
        p.click(".arrange-done")
        self.assertTrue(str(p.evaluate("bsv.store.db.lists[0].layout[0]")).startswith("pack:9901"))

    def test_a_checklist_of_your_own(self):
        p = self.open(start={9004: 1})
        self.go(p, "#/new-list", ".rules")
        p.click("text=Every Bella")
        p.wait_for_selector(".rules-found")
        p.click("text=Make the checklist")
        p.wait_for_selector(".pocket")
        self.assertEqual(p.inner_text(".top h1"), "Every Bella")
        n = p.inner_text(".set-hero-n").split()
        self.assertEqual(n[0], "1")
        self.assertGreater(int(n[2]), 30)

    def test_printing_placeholders(self):
        p = self.open(DUO)
        self.go(p, "#/print/s9", ".ph-sheet")
        self.assertEqual(p.locator(".ph-sheet").first.locator(".ph-cell").count(), 9)
        w, h = p.locator(".ph-cell").first.evaluate("e => [parseFloat(getComputedStyle(e).width) / 96 * 25.4, parseFloat(getComputedStyle(e).height) / 96 * 25.4]")
        self.assertAlmostEqual(w, 58.5, delta=.2)
        self.assertAlmostEqual(h, 88, delta=.2)


class Looks(App):
    def css(self, p, v):
        return p.evaluate("v => getComputedStyle(document.documentElement).getPropertyValue(v).trim()", v)

    def test_a_theme_for_every_set_and_each_set_page_in_its_own(self):
        p = self.open()
        self.go(p, "#/appearance", ".look-swatches")
        names = p.locator(".look-swatch-name").all_inner_texts()
        self.assertEqual(len(names), 22)
        self.assertEqual(names[:21], p.evaluate("bsv.data.setsNow().map(s => s.name)"))
        p.click(".look-swatch[aria-label='Royalty']")
        royal = self.css(p, "--acrylic")
        self.go(p, "#/set/s6", ".pocket")
        self.assertNotEqual(self.css(p, "--acrylic"), royal)
        self.go(p, "#/sets", ".set-grid")
        self.assertEqual(self.css(p, "--acrylic"), royal)
        self.go(p, "#/appearance", ".look-swatches")
        p.click("text=All in mine")
        self.go(p, "#/set/s6", ".pocket")
        self.assertEqual(self.css(p, "--acrylic"), royal)
        p.reload()
        p.wait_for_selector(".pocket")
        self.assertEqual(self.css(p, "--acrylic"), royal)

    def test_every_theme_reads_clearly(self):
        p = self.open()
        bad = p.evaluate("""() => { const {THEMES, palette, contrast} = bsv.looks, out = [];
          for (const t of THEMES) for (const dark of [false, true]) { const c = palette(t, dark);
            for (const [a, b, min] of [['ink','acrylic',7],['ink','case',7],['ink2','acrylic',4.5],['ink3','acrylic',4.3],['ink3','case',4.5],['onInk','ink',7],['accent','case',4.5],['onAccent','accent',4.5],['loss','case',4.5],['gain','case',4.5]])
              if (contrast(c[a], c[b]) < min) out.push([t.id, dark, a, b, contrast(c[a], c[b])]); }
          return out; }""")
        self.assertEqual(bad, [])

    def test_making_your_own_theme(self):
        p = self.open()
        self.go(p, "#/appearance", ".look-swatches")
        p.click("text=Make a theme")
        p.fill("[aria-label='Theme name']", "My pink one")
        p.evaluate("""() => { for (const [l, v] of [['Main color', '#f06ab0'], ['Accent color', '#7a2ad0']]) { const i = document.querySelector(`input[aria-label="${l}"]`); i.value = v; i.dispatchEvent(new Event('input', {bubbles: true})); } }""")
        p.select_option("select[aria-label='Pattern']", "butterflies")
        p.click("text=Save and use it")
        self.assertIn("My pink one", p.locator(".look-swatch[aria-pressed=true]").inner_text())
        self.assertIn("url(", self.css(p, "--pattern"))
        p.reload()
        p.wait_for_selector(".look-swatches")
        self.assertIn("My pink one", p.locator(".look-swatch[aria-pressed=true]").inner_text())

    def test_your_own_wallpaper(self):
        p = self.open()
        self.go(p, "#/appearance", ".look-swatches")
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "photo.webp")
            self.write(f, BLUE)
            p.set_input_files("input[aria-label='Choose a picture']", f)
            p.wait_for_selector(".look-frame")
        self.assertTrue(p.evaluate("bsv.looks.readLook().bg.on"))
        p.reload()
        p.wait_for_selector(".look-frame")
        p.click("text=Make a theme from my picture")
        p.wait_for_selector(".look-swatch[aria-label='From my picture']")
        self.assertIn("From my picture", p.locator(".look-swatch[aria-pressed=true]").inner_text())
        p.click("text=Remove picture")
        p.wait_for_selector(".look-frame", state="detached")
        self.assertFalse(p.evaluate("bsv.looks.readLook().bg.on"))


class Files(App):
    def pictures(self, d):
        f = os.path.join(d, "test.bsvpics")
        picture_file(f, [(9001, BLUE, 0), (9002, RED, 0), (9060, RED, 1)])
        return f

    def bring(self, p, *files):
        self.go(p, "#/settings", "[data-bring-in] + button")
        p.set_input_files("[data-bring-in]", list(files))
        p.wait_for_selector("[role=status]:has-text('dded'), [role=status]:has-text('already'), [role=alert]")

    def test_card_pictures_come_in_and_work_offline(self):
        p = self.open(helper=True)
        with tempfile.TemporaryDirectory() as d:
            self.bring(p, self.pictures(d))
        self.assertEqual(p.evaluate("bsv.pics.picCount()"), 3)
        self.go(p, "#/set/s9", ".pocket img")
        self.assertEqual(p.evaluate("[...document.querySelectorAll('.pocket')].slice(0, 3).map(x => !!x.querySelector('img'))"), [True, True, False])
        p.context.set_offline(True)
        p.reload()
        p.wait_for_selector(".pocket img")
        p.wait_for_function("document.querySelector('.pocket img').naturalWidth === 60")
        self.go(p, "#/card/9060", ".similar-tag")
        self.assertIn("regular card", p.inner_text(".similar-tag"))
        # a card's art as the wallpaper
        self.go(p, "#/card/9001", ".slab")
        p.click("text=Make it the wallpaper")
        p.wait_for_function("bsv.looks.readLook().bg && bsv.looks.readLook().bg.on")
        p.context.set_offline(False)

    def test_a_collection_file_twice_and_a_backup(self):
        p = self.open()
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "start.json")
            self.write(f, json.dumps(collection({9001: 1, 9002: 3})).encode())
            self.bring(p, f)
            self.assertIn("4 cards", p.inner_text("#main"))
            self.bring(p, f)
            self.assertIn("here already", p.inner_text("#main"))
            self.assertEqual(p.evaluate("bsv.store.db.items.length"), 2)
            # a card taken out stays out when the file comes in again
            p.evaluate("() => { bsv.store.remove('items', 'start-9001'); }")
            self.bring(p, f)
            self.assertEqual(p.evaluate("bsv.store.db.items.map(x => x.pid)"), [9002])
            # a backup, onto a new device
            with p.expect_download() as dl:
                p.click("text=Save a backup")
            b = os.path.join(d, "backup.json")
            dl.value.save_as(b)
            q = self.open()
            self.bring(q, b)
            self.assertEqual(q.evaluate("bsv.store.db.items.map(x => [x.pid, x.qty])"), [[9002, 3]])
            # and something that isn't one
            self.write(f, b'{"hello": 1}')
            self.go(q, "#/cards")
            self.go(q, "#/settings", "[data-bring-in] + button")
            q.set_input_files("[data-bring-in]", f)
            q.wait_for_selector("[role=alert]")


def query(url):
    u = urlparse(url)
    return u.hostname, {k: v[0] for k, v in parse_qs(u.query).items()}


class Wallpaper(App):
    def test_a_cards_art_without_its_border(self):
        p = self.open(helper=True)
        with tempfile.TemporaryDirectory() as d:
            picture_file(os.path.join(d, "t.bsvpics"), [(9001, BLUE, 0)])
            self.go(p, "#/settings", "[data-bring-in] + button")
            p.set_input_files("[data-bring-in]", os.path.join(d, "t.bsvpics"))
            p.wait_for_function("bsv.pics.picCount() === 1")
        self.go(p, "#/appearance", ".look-swatches")
        p.locator("button", has_text="Use a card's art").click()
        p.locator(".look-photo").first.click()
        p.wait_for_selector(".look-frame")
        size = p.evaluate("bsv.looks.pictureKept().then(k => createImageBitmap(k.blob)).then(b => [b.width, b.height])")
        self.assertAlmostEqual(size[0] / size[1], .74 * 60 / (.6 * 92), delta=.02)
        # moved to its left edge, it stays there
        p.locator(".look-frame").click(position={"x": 1, "y": 60})
        self.assertLessEqual(p.evaluate("bsv.looks.readLook().bg.x"), 2)
        self.assertLess(p.evaluate("parseFloat(document.querySelector('.look-bg').style.backgroundPosition)"), 3)


class Shop(App):
    def test_a_cards_links(self):
        p = self.open()
        self.go(p, "#/card/9032", ".shop-btns")
        ebay, amazon = [query(x.get_attribute("href")) for x in p.locator(".slab .shop-btns a").all()]
        self.assertEqual(ebay, ("www.ebay.com", {"_nkw": "bella sara (treasures,treasure) Nightingale", "_sacat": "0", "_sop": "15"}))
        self.assertEqual(amazon, ("www.amazon.com", {"k": "bella sara treasures Nightingale card", "s": "price-asc-rank"}))
        sold = query(p.locator("a", has_text="What it's sold for").get_attribute("href"))[1]
        self.assertEqual((sold["LH_Sold"], sold["LH_Complete"]), ("1", "1"))

    def test_every_set_and_product_has_links(self):
        p = self.open()
        n = p.evaluate("""() => { let n = 0; for (const p of [...bsv.data.setsNow().flatMap(s => bsv.data.cardsOfSet(s.no).concat(bsv.data.productsOfSet(s.no))), ...bsv.data.productsOfSet(0)]) {
          const q = bsv.shops.queryFor(p); if (!/^bella sara \\S/.test(q.ebay) || !/^bella sara \\S/.test(q.amazon) || /undefined|null/.test(q.ebay + q.amazon) || q.ebay.length > 340) throw new Error(p.id + ": " + q.ebay + " | " + q.amazon); n++; } return n; }""")
        self.assertEqual(n, 2420 + 223)
        self.go(p, "#/shop", ".shop-sets")
        self.assertEqual(p.locator(".shop-set").count(), 21)
        self.go(p, "#/shop/10", ".quick")
        self.assertEqual(p.locator(".quick b").all_inner_texts(), ["Everything", "Pick your cards", "Card lots", "Complete sets"])
        self.assertGreater(p.locator(".cover-tile").count(), 3)
        p.select_option("[aria-label='Kinds of eBay listing']", "auction")
        self.assertEqual(query(p.locator(".quick a").first.get_attribute("href"))[1]["LH_Auction"], "1")

    def test_searching_for_anything(self):
        p = self.open()
        self.go(p, "#/shop", ".search input")
        p.fill(".search input", "plush")
        p.wait_for_selector(".shop-any")
        self.assertEqual(query(p.locator(".shop-any a").first.get_attribute("href"))[1]["_nkw"], "bella sara plush")

    def test_saving_a_listing_and_your_price(self):
        p = self.open()
        self.go(p, "#/card/9004", ".btn-row")
        p.click("text=Want it")
        self.go(p, "#/hunt", ".hunt-group")
        p.click(".hunt-group summary")
        p.click("text=Set your price")
        p.fill(".sheet input", "0.75")
        p.locator(".sheet button", has_text="Save").click()
        self.assertEqual(p.locator(".tab-badge").count(), 0)
        p.click("text=Save its link here")
        p.fill(".sheet input[type=url]", "Look! https://www.ebay.com/itm/Bella-Sara/123456789012?hash=abc&mkcid=16")
        self.assertIn("A link to eBay", p.inner_text(".sheet"))
        p.fill(".sheet input[type=number]", "0.5")
        p.fill(".sheet input[type=search]", "bella treasures 4/55")
        p.locator(".sheet button.row").first.click()
        p.click(".sheet >> text=Save it")
        self.assertEqual(p.evaluate("bsv.store.db.finds.map(f => [f.url, f.shop, f.price, f.pid])"), [["https://www.ebay.com/itm/123456789012", "eBay", 0.5, 9004]])
        self.assertEqual(p.inner_text(".tab-badge"), "1")   # (at your price)
        self.assertIn("At your price", p.inner_text("#main"))
        p.click("text=Bought it")
        p.click(".sheet >> text=Add to collection")
        self.assertEqual(p.evaluate("[bsv.store.db.items.map(x => [x.pid, x.paid]), bsv.store.db.wants.length]"), [[[9004, 0.5]], 0])

    def test_is_this_a_good_price(self):
        p = self.open()
        self.go(p, "#/hunt", ".search input")
        p.fill(".search input", "bella treasures 4/55")
        p.locator("button.row").first.click()
        for ask, word in (("0.5", "Good price"), ("1.05", "Fair"), ("3", "High")):
            p.fill(".sheet input[type=number]", ask)
            self.assertIn(word, p.inner_text(".verdict"))


SOON, OVER = [(datetime.now(timezone.utc) + timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M:%SZ") for h in (5, -1)]
NOW = {"at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "sets": {
    "9": [{"id": "1", "t": "Bella Sara Treasures 4/55 Bella", "p": 2.0, "s": 0.0, "u": "https://www.ebay.com/itm/1", "c": "New", "m": [9004]},
          {"id": "2", "t": "Bella Sara Treasures lot", "p": 1.0, "s": 4.0, "u": "https://www.ebay.com/itm/2", "a": 1, "n": 3, "e": SOON},
          {"id": "3", "t": "Bella Sara Treasures over", "p": 1.0, "u": "https://www.ebay.com/itm/3", "a": 1, "n": 3, "e": OVER}],
    "0": [{"id": "4", "t": "Bella Sara plush horse", "p": 12.0, "u": "https://www.ebay.com/itm/4"}]}}


class Live(App):
    listings = NOW

    def test_whats_on_ebay_now(self):
        p = self.open()
        self.go(p, "#/shop/9", ".live-row")
        self.assertEqual(p.locator(".live-row .row-title").all_inner_texts(), ["Bella Sara Treasures 4/55 Bella", "Bella Sara Treasures lot"])
        self.assertIn("3 bids", p.locator(".live-row").nth(1).inner_text())
        p.locator(".live-row .link").first.click()
        self.assertEqual(p.evaluate("bsv.store.db.finds.map(f => [f.url, f.pid, f.price])"), [["https://www.ebay.com/itm/1", 9004, 2]])
        self.go(p, "#/card/9004", ".live-row")
        self.assertEqual(p.locator(".live-row").count(), 1)
        self.go(p, "#/shop", ".search input")
        p.fill(".search input", "plush")
        p.wait_for_selector(".live-row")
        self.assertIn("eBay checked", p.inner_text("#main"))


class Old(App):
    listings = dict(NOW, at="2026-12-01T00:00:00Z")

    def test_old_listings_arent_shown(self):
        p = self.open()
        self.go(p, "#/shop/9", ".quick")
        self.assertEqual(p.locator(".live-row").count(), 0)


class FakeDrive:
    """Google Drive's files API, the few calls the app makes."""
    def __init__(self, who="her@example.com"):
        self.files, self.n, self.who = {}, 0, who

    def handle(self, route, request):
        u = urlparse(request.url)
        q = parse_qs(u.query)
        if u.path == "/drive/v3/about":
            return route.fulfill(json={"user": {"emailAddress": self.who}})
        m = re.match(r"^/(upload/)?drive/v3/files/?([^/?]*)$", u.path)
        if not m:
            return route.fulfill(json={})
        upload, fid = bool(m.group(1)), m.group(2)
        if request.method == "GET" and not fid:
            name = re.search(r"name = '([^']+)'", q.get("q", [""])[0])
            return route.fulfill(json={"files": [{"id": i} for i, f in self.files.items() if name and f["name"] == name.group(1)]})
        if request.method == "GET":
            if fid not in self.files:
                return route.fulfill(status=404, body="{}")
            if q.get("alt") == ["media"]:
                return route.fulfill(body=self.files[fid]["content"], content_type="application/json")
            return route.fulfill(json={"id": fid, "trashed": False})
        if request.method == "POST" and not upload:
            self.n += 1
            self.files["f%d" % self.n] = {"name": json.loads(request.post_data)["name"], "content": ""}
            return route.fulfill(json={"id": "f%d" % self.n})
        if request.method == "PATCH" and upload:
            self.files[fid]["content"] = request.post_data
            return route.fulfill(json={"id": fid})
        if request.method == "POST" and upload:
            parts = [x for x in re.split(r"--bsv[a-z0-9]+(?:--)?(?:\r\n)?", request.post_data_buffer.decode("latin-1")) if x.strip()]
            self.n += 1
            fid = "f%d" % self.n
            self.files[fid] = {"name": json.loads(parts[0].split("\r\n\r\n", 1)[1])["name"], "content": parts[1].split("\r\n\r\n", 1)[1].rstrip("\r\n")}
            return route.fulfill(json={"id": fid})
        return route.fulfill(status=400, body="{}")


class Sync(App):
    def device(self, drive, **more):
        def setup(c):
            c.add_init_script("""localStorage.setItem('bsv.google.gdriveToken', JSON.stringify({token: 'tok', expiresAt: Date.now() + 36e5})); if (!localStorage.getItem('bsv.sync')) localStorage.setItem('bsv.sync', JSON.stringify({on: true}));""")
            c.route("https://www.googleapis.com/**", drive.handle)
        p = self.open(setup=setup, **more)
        p.evaluate("() => bsv.sync.syncNow()")
        return p

    def test_two_devices_stay_the_same(self):
        drive = FakeDrive()
        hers, his = self.device(drive), self.device(drive)
        sync = lambda p: p.evaluate("() => bsv.sync.syncNow()")
        hers.evaluate("o => bsv.backup.takeFile(new File([JSON.stringify(o)], 'c.json'))", collection({9001: 1, 9002: 1}))
        hers.evaluate("() => { bsv.store.put('values', {id: 'v9001', pid: 9001, v: 7, at: '2026-12-26', was: []}); bsv.store.put('lists', {id: 's9', kind: 'set', setId: 9, name: 'Treasures', view: 'flip', skip: []}); }")
        sync(hers), sync(his)
        self.assertEqual(sorted(self.db(his, "items.map(x => x.pid)")), [9001, 9002])
        self.assertEqual(self.db(his, "values.map(x => x.v)"), [7])
        his.evaluate("() => { bsv.store.remove('items', 'start-9002'); bsv.store.put('items', {id: 'n', pid: 9003, cond: 'NM', qty: 1, place: '', added: '2026-12-26'}); }")
        sync(his), sync(hers)
        self.assertEqual(sorted(self.db(hers, "items.map(x => x.pid)")), [9001, 9003])
        self.assertEqual(self.db(hers, "lists.map(x => x.view)"), ["flip"])
        self.assertEqual([f["name"] for f in drive.files.values()], ["Bella Sara Vault sync.json"])


CODE = "K7QM-4TXN-9RWP"


def locked_files(folder):
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "t.bsvpics")
        picture_file(f, [(9001 + i, BLUE if i % 2 else RED, 0) for i in range(60)])
        was, lock_files.PART = lock_files.PART, 2000   # (a few small parts)
        try:
            lock_files.lock(f, json.dumps(collection({9001: 1, 9002: 3}, lists=[{"id": "s9", "kind": "set", "setId": 9, "name": "Treasures", "skip": [], "follow": True, "mod": 1}])).encode(), CODE, folder)
        finally:
            lock_files.PART = was


class Code(App):
    locked = staticmethod(locked_files)

    def test_the_code_brings_everything_in(self):
        p = self.open(helper=True)
        box = p.locator(".code-box input")
        box.fill("k7qm 4txn 9rwx")
        p.click(".code-box button")
        p.wait_for_selector("[role=alert]")
        self.assertIn("isn't right", p.inner_text("[role=alert]"))
        self.assertEqual(self.db(p, "items.length"), 0)
        box.fill("k7qm4txn9rwp")   # (small letters, no dashes)
        p.click(".code-box button")
        p.wait_for_selector(".worth-value")
        self.assertIn("4 cards", p.inner_text("#main"))
        p.wait_for_function("bsv.pics.picCount() === 60")
        self.go(p, "#/set/s9", ".pocket img")
        p.wait_for_function("document.querySelector('.pocket img').naturalWidth === 60")
        self.go(p, "#/settings", ".code-shown")
        self.assertEqual(p.inner_text(".code-shown"), CODE)
        # a card taken out stays out, and nothing is fetched twice
        asked = []
        p.on("request", lambda r: asked.append(r.url) if ".bin" in r.url else None)
        p.evaluate("() => { bsv.store.remove('items', 'start-9001'); }")
        p.reload()
        p.wait_for_function("window.bsv && bsv.store.db.loaded && bsv.pics.picCount() === 60")
        p.wait_for_timeout(500)
        self.assertEqual((self.db(p, "items.map(x => x.pid)"), asked), ([9002], []))

    def test_a_lost_connection_carries_on_where_it_was(self):
        p = self.open(helper=True)
        n = [0]

        def some(route):
            n[0] += 1
            route.abort() if n[0] > 1 else route.continue_()
        p.route("**/locked/part*.bin", some)
        p.fill(".code-box input", CODE)
        p.click(".code-box button")
        p.wait_for_function("bsv.pics.picCount() > 0")
        self.go(p, "#/settings", "[role=alert]")
        got = p.evaluate("bsv.pics.picCount()")
        self.assertTrue(0 < got < 60)
        p.unroute("**/locked/part*.bin")
        asked = []
        p.on("request", lambda r: asked.append(r.url) if "part" in r.url else None)
        p.locator("[role=alert] button").click()
        p.wait_for_function("bsv.pics.picCount() === 60")
        self.assertFalse([u for u in asked if "part01" in u])

    def test_taking_the_pictures_away_and_getting_them_back(self):
        p = self.open(helper=True)
        p.fill(".code-box input", CODE)
        p.click(".code-box button")
        p.wait_for_function("bsv.pics.picCount() === 60")
        self.go(p, "#/settings", ".code-shown")
        p.click("text=Remove the pictures")
        p.wait_for_function("bsv.pics.picCount() === 0")
        p.reload()
        p.wait_for_function("window.bsv && bsv.store.db.loaded")
        p.wait_for_timeout(600)
        self.assertEqual(p.evaluate("bsv.pics.picCount()"), 0)
        p.click("text=Get the pictures")
        p.wait_for_function("bsv.pics.picCount() === 60")
        # cleared by the phone itself: they come back without asking
        p.evaluate("() => caches.delete('bsv-pics')")
        p.reload()
        p.wait_for_function("window.bsv && bsv.store.db.loaded")
        p.wait_for_function("caches.open('bsv-pics').then(c => c.keys()).then(k => k.length === 60)")

    def test_the_locked_files_say_nothing_without_the_code(self):
        with tempfile.TemporaryDirectory() as d:
            locked_files(d)
            for f in os.listdir(d):
                with open(os.path.join(d, f), "rb") as h:
                    b = h.read()
                for word in (b"RIFF", b"WEBP", b"items", b"Treasures", b"BSVPICS", CODE.encode(), CODE.replace("-", "").encode()):
                    self.assertNotIn(word, b, f)


class Hers(Sync):
    locked = staticmethod(locked_files)

    def test_a_second_device_only_signs_in(self):
        drive = FakeDrive()
        first = self.device(drive)
        first.fill(".code-box input", CODE)
        first.click(".code-box button")
        first.wait_for_selector(".worth-value")
        first.evaluate("() => bsv.sync.syncNow()")
        second = self.device(drive, helper=True)
        second.wait_for_function("bsv.pics.picCount() === 60")
        self.assertEqual(sorted(self.db(second, "items.map(x => [x.pid, x.qty])")), [[9001, 1], [9002, 3]])
        self.go(second, "#/settings", ".code-shown")
        self.assertIn("Kept in her@example.com's Google Drive", second.inner_text("#main"))

    def test_changing_to_her_own_account(self):
        his, hers = FakeDrive("his@example.com"), FakeDrive("her@example.com")
        now = [his]

        def setup(c):
            c.add_init_script("""if (!localStorage.getItem('bsv.sync')) { localStorage.setItem('bsv.google.gdriveAccount', '111'); localStorage.setItem('bsv.sync', JSON.stringify({on: true})); localStorage.setItem('bsv.google.gdriveToken', JSON.stringify({token: 'his', expiresAt: Date.now() + 36e5})); }""")
            c.route("https://www.googleapis.com/**", lambda r, q: now[0].handle(r, q))
        p = self.open(setup=setup, start={9001: 1})
        p.evaluate("""async b => { const blob = await (await fetch('data:image/webp;base64,' + b)).blob(); bsv.photos.savePhoto({id: 9001, number: '1/55'}, blob); await bsv.sync.syncNow(); }""", __import__("base64").b64encode(BLUE).decode())
        self.go(p, "#/settings", ".btn-row")
        self.assertIn("Kept in his@example.com's", p.inner_text("#main"))
        self.assertEqual(len(his.files), 3)   # (the collection, the photos' folder, a photo)
        before = json.dumps({k: v["name"] for k, v in his.files.items()})
        # the sign-in window: Google is asked to let her choose, and comes back with her account
        with p.expect_popup() as pop:
            p.route("https://accounts.google.com/**", lambda r: r.abort())
            p.context.route("https://accounts.google.com/**", lambda r: r.fulfill(body="<p>Google</p>", content_type="text/html"))
            p.click("text=Use a different account")
        pop.value.wait_for_load_state()
        q = parse_qs(urlparse(pop.value.url).query)
        self.assertEqual((q["prompt"], q["redirect_uri"]), (["select_account"], [self.url + "oauth.html"]))
        now[0] = hers
        p.evaluate("""() => { localStorage.setItem('bsv.google.gdriveAccount', '222'); localStorage.setItem('bsv.google.gdriveToken', JSON.stringify({token: 'hers', expiresAt: Date.now() + 36e5})); }""")
        p.wait_for_function("document.querySelector('#main').innerText.includes(\"Kept in her@example.com's\")")
        self.assertEqual(sorted(f["name"] for f in hers.files.values()), ["Bella Sara Vault photo 1/55.jpg", "Bella Sara Vault photos", "Bella Sara Vault sync.json"])
        self.assertEqual(json.dumps({k: v["name"] for k, v in his.files.items()}), before)
        saved = json.loads(next(f["content"] for f in hers.files.values() if f["name"].endswith("sync.json")))
        self.assertEqual([x["pid"] for x in saved["stores"]["items"]], [9001])
        # signed out: nothing on this device goes
        p.click("text=Sign out")
        self.assertEqual(self.db(p, "items.length"), 1)
        self.assertIsNone(p.evaluate("localStorage.getItem('bsv.google.gdriveToken')"))


class Sizes(App):
    SCREENS = ["cards", "sets", "set/s9", "set/s20", "shop", "shop/9", "hunt", "value/time", "value/sets", "value/top", "card/9004", "card/9901", "add?q=bella", "settings", "appearance", "new-list", "print/s9"]

    def test_nothing_is_wider_than_the_screen(self):
        for size in ((320, 640), PHONE, DUO, (957, 673), PC):
            p = self.open(size, start={9001: 1, 9004: 2, 4008: 1}, color_scheme="dark" if size == DUO else "light")
            for s in self.SCREENS:
                self.go(p, "#/" + s, "#main")
                p.wait_for_timeout(120)
                wide = p.evaluate("""() => { const sh = document.querySelector('.shell'), W = innerWidth; if (sh.scrollWidth > sh.clientWidth + 1 && !location.hash.includes('print')) return ['page', sh.scrollWidth, W];
                  for (const e of document.querySelectorAll('#main .btn, #main .chip, #main .row, #main h1, #main h2, #main .input')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) return [e.className, r.left, r.right, W]; } return null; }""")
                self.assertIsNone(wide, "%s at %s" % (s, size))
            p.context.close()

    def test_words_on_buttons_arent_cut_off(self):
        for size in ((320, 640), PHONE):
            p = self.open(size, start={9001: 1})
            for s in self.SCREENS:
                self.go(p, "#/" + s, "#main")
                p.wait_for_timeout(60)
                cut = p.evaluate("""() => [...document.querySelectorAll('#main .btn, #main .chip')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.innerText)""")
                self.assertEqual(cut, [], "%s at %s" % (s, size))
            p.context.close()


if __name__ == "__main__":
    unittest.main()
