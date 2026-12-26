#!/usr/bin/env python3
"""source/cards.json from the "Bella Sara Master Set Tracker" Google Sheet's Check List tabs, saved as JSON:
  [{"set": name, "rows": [{"num", "name", "type", "value", "source", "notes", "detail"}]}]
Every item keeps the number it already has (set number x 1000 + its place in the set), so a new copy of the tracker with
new values never disturbs anyone's collection. Items the tracker doesn't list any more stay; new ones go at the end.
Which cards are checked off is never written here: this file is public.
Run: python tools/from_tracker.py tracker.json 2026-12-12
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "source", "cards.json")
# (name, code, date, what eBay sellers call it, plain words for Amazon)
SETS = [
    ("First Series", "1ST", "2006-10", '("first series","1st series","series 1","1st edition","first edition")', "first series"),
    ("Second Series", "2ND", "2007-03", '("second series","2nd series","series 2","2nd edition","second edition")', "second series"),
    ("Northern Lights", "NOR", "2007-06", "northern lights", "northern lights"),
    ("Ancient Lights", "ANC", "2007-10", "ancient lights", "ancient lights"),
    ("Mythology", "MYT", "2007-11", "mythology", "mythology"),
    ("Native Lights", "NAT", "2008-03", "native lights", "native lights"),
    ("Magical Friends", "FRI", "2008-06", "magical friends", "magical friends"),
    ("Baby Bella", "BAB", "2008-10", "baby bella", "baby bella"),
    ("Treasures", "TRE", "2009-01", "(treasures,treasure)", "treasures"),
    ("Royalty", "ROY", "2009-06", "royalty", "royalty"),
    ("Bella's Ball", "BAL", "2009-10", "ball", "bella's ball"),
    ("Sunflowers", "SUN", "2010-03", "(sunflowers,sunflower)", "sunflowers"),
    ("Moonfairies", "MOO", "2010-06", '(moonfairies,moonfairy,"moon fairies")', "moonfairies"),
    ("Starlights", "STA", "2010-10", '(starlights,starlight)', "starlights"),
    ("Spring Carnival", "SPR", "2011-02", "spring carnival", "spring carnival"),
    ("Summer Camp", "SUM", "2011-05", "summer camp", "summer camp"),
    ("Winter Festival", "WIN", "2011-10", "winter festival", "winter festival"),
    ("The Best of Bella Sara", "BEST", "2012-02", '"best of"', "best of"),
    ("Magical Chibis", "CHI", "2012-06", "(chibis,chibi)", "magical chibis"),
    ("Herds from North of North", "HER", "2012-10", '("north of north",herds)', "north of north"),
    ("Foals", "FOA", "2013", "(foals,prototype)", "foals"),
]


def money(v):
    v = re.sub(r"[$,\s]", "", str(v or ""))
    return round(float(v), 2) if re.fullmatch(r"\d+(\.\d+)?", v) else None


def build(tracker, day, old=None):
    by = {s["set"]: s["rows"] for s in tracker}
    kept = {}
    for c in (old or {}).get("cards", []):
        kept.setdefault((c[0] // 1000, c[1], c[2], c[3]), c)
    cards = []
    for n, (name, *_rest) in enumerate(SETS, 1):
        used, here = set(), []
        top = max([c[0] for c in (old or {}).get("cards", []) if c[0] // 1000 == n] or [n * 1000])
        for r in by.get(name, []):
            key = (n, r["num"], r["name"], r["type"])
            was = kept.get(key)
            if was:
                pid = was[0]
            else:
                top += 1
                pid = top
            used.add(pid)
            src = r["source"] if r["source"] in ("Sold", "Listed", "Estimate") else ""
            here.append([pid, r["num"], r["name"], r["type"], money(r["value"]) if src else None, src,
                         re.sub(r"^(Sold|Listed|Estimate): ", "", r["detail"]) if src else "", r["notes"]])
        here += [c for c in (old or {}).get("cards", []) if c[0] // 1000 == n and c[0] not in used]
        cards += here
    return {"valued": day, "sets": [[n, *s] for n, s in enumerate(SETS, 1)], "cards": cards}


def write(d):
    with open(OUT, "w", encoding="utf-8") as f:
        f.write('{"valued": %s,\n"sets": [\n%s\n],\n"cards": [\n%s\n]}\n' % (json.dumps(d["valued"]), ",\n".join(json.dumps(s, ensure_ascii=False) for s in d["sets"]),
                                                                            ",\n".join(json.dumps(c, ensure_ascii=False) for c in d["cards"])))


if __name__ == "__main__":
    tracker = json.load(open(sys.argv[1], encoding="utf-8"))
    old = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else None
    d = build(tracker, sys.argv[2], old)
    write(d)
    print(len(d["cards"]), "items in", len(d["sets"]), "sets")
