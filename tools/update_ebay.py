#!/usr/bin/env python3
"""What's for sale on eBay right now, for every Bella Sara set: work/listings.json, which build_data.py puts in the app.

Needs eBay's say-so first: an eBay developer account whose keys are approved for the Buy (Browse) API. The keys are read
from EBAY_CLIENT_ID and EBAY_CLIENT_SECRET (GitHub secrets: they're never in the app or this repository). Without them it
does nothing, and the app's Shop opens eBay at the right search instead.

It asks eBay for every listing that says "bella sara" (200 at a time), then works out here which set, and which cards,
each is for. About 30 to 60 requests a run, four runs a day: far under eBay's 5,000 a day. Listings are only shown while
they're fresh, and nothing here is used to work out what a card is worth.
Run: EBAY_CLIENT_ID=... EBAY_CLIENT_SECRET=... python tools/update_ebay.py
"""
import base64, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
API = os.environ.get("EBAY_API", "https://api.ebay.com")   # (a test points this at a pretend eBay)
PER_SET, PAGE, MOST = 250, 200, 10000                      # (eBay gives at most the first 10,000 of a search)


def ask(url, data=None, headers=None, tries=3):
    for n in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers or {}), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429 or n == tries - 1:
                raise SystemExit("eBay said no (%d): %s" % (e.code, e.read().decode("utf-8", "replace")[:300]))
        except urllib.error.URLError as e:
            if n == tries - 1:
                raise SystemExit("eBay couldn't be reached: %s" % e.reason)
        time.sleep(3 * (n + 1))


def token(cid, secret):
    basic = base64.b64encode(("%s:%s" % (cid, secret)).encode()).decode()
    body = urllib.parse.urlencode({"grant_type": "client_credentials", "scope": "https://api.ebay.com/oauth/api_scope"}).encode()
    return ask(API + "/identity/v1/oauth2/token", body, {"Authorization": "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded"})["access_token"]


def everything(tok):
    seen, at = {}, 0
    while at < MOST:
        q = urllib.parse.urlencode({"q": "bella sara", "limit": PAGE, "offset": at, "sort": "newlyListed", "filter": "buyingOptions:{FIXED_PRICE|AUCTION}"})
        d = ask(API + "/buy/browse/v1/item_summary/search?" + q, headers={"Authorization": "Bearer " + tok, "X-EBAY-C-MARKETPLACE-ID": "EBAY_US"})
        got = d.get("itemSummaries") or []
        for it in got:
            seen[it["itemId"]] = it
        at += PAGE
        if not got or at >= d.get("total", 0):
            break
    return list(seen.values())


# ---------- which set and cards a listing is for ----------
def plain(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().replace("&", " ").replace("'", "")
    return " " + re.sub(r"[^a-z0-9/]+", " ", s).strip() + " "


# (what a title says for each set; the longer names first, so "bella's ball" isn't "ball" of something else)
WORDS = {1: ["first series", "1st series", "series 1", "first edition", "1st edition"], 2: ["second series", "2nd series", "series 2", "second edition", "2nd edition"], 3: ["northern lights"],
         4: ["ancient lights"], 5: ["mythology"], 6: ["native lights"], 7: ["magical friends"], 8: ["baby bella"], 9: ["treasures", "treasure"], 10: ["royalty"], 11: ["bellas ball", "bella ball", "ball"],
         12: ["sunflowers", "sunflower"], 13: ["moonfairies", "moonfairy", "moon fairies", "moon fairy"], 14: ["starlights", "starlight"], 15: ["spring carnival"], 16: ["summer camp"],
         17: ["winter festival"], 18: ["best of bella", "best of"], 19: ["chibis", "chibi"], 20: ["north of north", "herds"], 21: ["prototype", "foals set", "foals series"]}
FOIL = re.compile(r" (shiny|foil|foiled|foils|holo|holographic|holofoil|rainbow) ")
LOTS = re.compile(r" (lot|lots|bundle|collection|choose|pick|select|singles|complete|set of|cards) ")
KIND = {"Sticker": r" stickers? ", "Tattoo": r" tattoos? ", "Ticket": r" tickets? ", "Lenticular": r" (lenticular|3d) ", "Promo": r" promos? ", "Promo Shiny": r" promos? ", "Postcard": r" postcards? ", "Jumbo": r" (jumbo|oversized?) "}
GROUP = {"pack": r" (booster )?packs? ", "blister": r" blisters? ", "box": r" (booster|display|sealed) box ", "case": r" case ", "value": r" (value|gift) (box|pack|set) ", "gift": r" (gift|box) set ", "tin": r" tins? ",
         "lot": r" (lots?|bundle) "}


def sets_of(title):
    t = plain(title).replace(" bella sara ", " ")
    out = [no for no, ws in WORDS.items() if any(" " + w + " " in t for w in ws)]
    # ("ball" alone is Bella's Ball only when no other set is named)
    if 11 in out and len(out) > 1 and " bellas ball " not in t:
        out.remove(11)
    return out


def matcher(cards, products):
    by = {}
    for pid, num, name, kind, *_ in cards["cards"]:
        names = [n for n in (plain(x).strip() for x in re.split(r"&|,| and ", re.sub(r"\([^)]*\)", " ", name))) if n]
        by.setdefault(pid // 1000, []).append((pid, str(num).lower(), names, kind))
    things = {}
    for p in products:
        things.setdefault(p[1], []).append(p)

    def match(no, title):
        t = plain(title).replace(" bella sara ", " ", 1)
        foil, out = bool(FOIL.search(t)), []
        numbers = set(re.findall(r" ([a-z]{0,2}\d{1,3}/\d{1,3}) ", t.replace(" ", "  ")))
        # (the biggest thing it says it is: "booster box, 36 packs" is a box. A pack's cover, when the title names one)
        kind_of = next((g for g in ("case", "box", "value", "gift", "tin", "blister", "pack", "lot") if re.search(GROUP[g], t) and any(p[2] == g for p in things.get(no, []))), None)
        same = [p for p in things.get(no, []) if p[2] == kind_of]
        covers = [p for p in same if p[4] and plain(p[4].replace(" cover", "")) in t]
        sealed = [p[0] for p in covers or same]
        named = {}
        for pid, num, names, kind in by.get(no, []):
            shiny, special = kind in ("Shiny", "Lenticular"), kind in KIND
            if num and num in numbers:
                out.append(pid)
            elif not numbers and not LOTS.search(t) and not sealed and names and all(" " + n + " " in t for n in names):
                if special and re.search(KIND[kind], t) or not special and shiny == foil and not any(re.search(k, t) for k in KIND.values()):
                    named[pid] = len(names)
        # ("Bella & Jewel" is the card with both, not each one's own)
        out += [p for p, n in named.items() if n == max(named.values())]
        return (out or sealed)[:12]
    return match


def listing(it):
    auction = "AUCTION" in (it.get("buyingOptions") or []) and "FIXED_PRICE" not in (it.get("buyingOptions") or [])
    price = (it.get("currentBidPrice") if auction else None) or it.get("price") or {}
    if price.get("currency", "USD") != "USD" or not price.get("value"):
        return None
    ship = None
    for s in it.get("shippingOptions") or []:
        c = (s.get("shippingCost") or {}).get("value")
        if c is not None:
            ship = float(c) if ship is None else min(ship, float(c))
    n = it["itemId"].split("|")
    out = {"id": n[1] if len(n) > 1 else it["itemId"], "t": it.get("title", ""), "p": round(float(price["value"]), 2), "u": "https://www.ebay.com/itm/" + n[1] if len(n) > 1 else it.get("itemWebUrl", "")}
    if ship is not None:
        out["s"] = round(ship, 2)
    if (it.get("image") or {}).get("imageUrl", "").startswith("https://"):
        out["i"] = it["image"]["imageUrl"]
    if it.get("condition"):
        out["c"] = it["condition"]
    if auction:
        out.update(a=1, n=it.get("bidCount") or 0, e=it.get("itemEndDate") or "")
    return out


def sort_out(items, cards, products, now=None):
    match, sets = matcher(cards, products), {}
    for it in items:
        x = listing(it)
        if not x or not re.search(r" bella ?sara", plain(x["t"])):
            continue
        for no in sets_of(x["t"]) or [0]:
            m = match(no, x["t"]) if no else []
            sets.setdefault(no, []).append(dict(x, m=m) if m else dict(x))
    for no, l in sets.items():
        l.sort(key=lambda x: (0 if x.get("m") else 1, x["p"] + x.get("s", 0)))
        del l[PER_SET:]
    return {"at": (now or datetime.now(timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ"), "sets": {str(k): v for k, v in sorted(sets.items())}}


if __name__ == "__main__":
    cid, secret = os.environ.get("EBAY_CLIENT_ID", "").strip(), os.environ.get("EBAY_CLIENT_SECRET", "").strip()
    if not cid or not secret:
        print("eBay isn't connected (no keys): the app opens eBay's own search instead")
        sys.exit(0)
    load = lambda n: json.load(open(os.path.join(ROOT, "source", n), encoding="utf-8"))
    found = everything(token(cid, secret))
    d = sort_out(found, load("cards.json"), load("products.json"))
    os.makedirs(os.path.join(ROOT, "work"), exist_ok=True)
    with open(os.path.join(ROOT, "work", "listings.json"), "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    print("%d listings from eBay; %d kept across %d sets, %d matched to a card or product" % (len(found), sum(map(len, d["sets"].values())), len([k for k in d["sets"] if k != "0"]), sum(1 for l in d["sets"].values() for x in l if x.get("m"))))
