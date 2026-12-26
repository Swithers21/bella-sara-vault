#!/usr/bin/env python3
"""source/products.json: everything Bella Sara sold besides single cards, set by set, for the marketplace (packs, boxes,
tins, gift sets, books, toys...), with what to search for on eBay and Amazon. Numbers never change once given out:
set x 1000 + 900 and up, or 99001 and up for things that belong to no one set. Add new ones at the END of a list.
Run: python tools/build_products.py
"""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
# set number -> (the packs' covers, [(kind, name, note)])
BLISTER, DOUBLE = ("blister", "Blister pack", "One pack on a hanging card"), ("blister", "Double blister pack", "Two packs on a hanging card")
box = lambda n: ("box", "Booster box", "%d packs" % n)
bbox = ("box", "Blister box", "12 blister packs")
CASE = ("case", "Booster case", "12 booster boxes")
value = lambda n: ("value", "Value Box", ("%d packs" % n if n > 1 else "Packs") + " and extras")
SETS = {
    1: (["Bella", "Jewel", "Fiona", "Thunder"], [BLISTER, box(36), value(1)]),
    2: (["Bella", "Fiona", "Hummingbird", "Jewel", "Thunder"], [BLISTER, bbox, box(36), value(5), ("value", "Box of Wonders", "4 packs; sold in Europe")]),
    3: (["Bella", "Froya", "Fiona", "Jewel"], [BLISTER, bbox, box(36), value(5)]),
    4: (["Athena", "Nike", "Juno", "Venus"], [BLISTER, DOUBLE, bbox, box(36), value(4), ("value", "Plushie Gift Box", "A plush horse and 1 pack")]),
    5: (["Athena", "Bella", "Froya", "Nike", "Venus"], [BLISTER, ("box", "Blister box", ""), box(36), ("value", "Box of Wonders", "2 packs; sold in Europe"), ("tin", "Asmodée tin", "2 to 4 packs; sold in France")]),
    6: (["Bella", "Cheyenne", "Chumash", "Navajo", "Osage"], [BLISTER, ("blister", "Combo pack", "2 packs"), box(36), value(4)]),
    7: (["Anemone", "Bella", "Beran", "Ondine", "Edana"], [BLISTER, box(36), value(1)]),
    8: (["Bella", "Cirra", "Petal", "Janie"], [BLISTER, DOUBLE, box(36), value(4)]),
    9: (["Bella", "Jewel", "Mahina", "Empress"], [BLISTER, DOUBLE, box(36), value(4)]),
    10: (["Bella", "Honora", "Kitty", "Kora", "Nike"], [BLISTER, DOUBLE, ("blister", "Combo pack", "Sold in Germany"), box(36), CASE, value(4)]),
    11: (["Athena", "Bella", "Fiona", "Seraphia", "Venus"], [BLISTER, ("blister", "Double blister pack", "Two packs and a lenticular card"), box(36), CASE, ("value", "Play Pack", ""), ("binder", "Collector album", "Sold in Europe, with promo cards")]),
    12: (["Bluebell", "Sunflower", "Wings", "Lavender", "Waterlily"], [BLISTER, ("blister", "Double blister pack", "Two packs and a lenticular card"), box(24), CASE, ("value", "Box of Wonders", "Sold in Europe, with a promo card")]),
    13: (["Chortlebones", "Lillova", "Maypop", "Moonfairy", "Tiara"], [BLISTER, ("blister", "Combo pack", "Sold in Germany"), box(24), CASE, ("value", "Box of Wonders", "Sold in Europe, with a promo card")]),
    14: (["Aurora", "Bella", "Stardust", "Starlight", "Tycho"], [BLISTER, bbox, ("box", "Gravity feeder", "24 packs"), box(24), CASE]),
    15: (["Airistos", "Bella", "Saturna", "Jewel", "Pantheon"], [BLISTER, box(24), ("box", "Gravity feeder", "24 packs")]),
    16: (["Bella", "Maplewind", "Potpourri", "River Spirit", "Ruskin"], [BLISTER, box(24), ("box", "Gravity feeder", "24 packs")]),
    17: (["Elemyn", "Magi", "Holiday", "Jubilee"], [BLISTER, box(24)]),
    18: (["Aurora", "Nova", "Thunder", "Pink Lady"], [box(24), CASE]),
    19: (["Airy & Lotus Hedgehog", "Bella & Mote", "Coral & Purrwing", "Starstone Otter & Mustang"], [box(24), CASE, ("binder", "Collector album", "Sold in Germany")]),
    20: (["Bella", "Colour", "Fiona", "Chumash", "Elemyn"], [BLISTER, box(24), CASE]),
    21: ([], [("value", "Prototype set with portfolio", "45 trial cards; very few exist")]),
}
# (eBay takes "(a,b)" as either word; Amazon gets plain words)
WORDS = {"Blister pack": ("blister", "blister pack"), "Double blister pack": ("(double,2-pack) blister", "double blister pack"), "Combo pack": ("(combo,combi) pack", "combo pack"),
         "Booster box": ("(booster box,display box,\"sealed box\")", "booster box"), "Blister box": ("blister box", "blister box"), "Booster case": ("(case,\"sealed case\")", "booster case"),
         "Value Box": ("\"value box\"", "value box"), "Gravity feeder": ("(\"gravity feeder\",\"24 packs\",display)", "gravity feeder")}
# things that belong to no one set: (group, name, note, eBay, Amazon)
MORE = [
    ("tin", "2007 Holiday Collector Tin", "Packs from the first four sets and a shiny Zephyros promo", "2007 (holiday,collector) tin", "2007 holiday tin"),
    ("tin", "2008 Holiday Collector Tins", "Two designs: Beran & Rosebriar, Iceking & Nyx", "2008 (holiday,collector) tin", "2008 holiday tin"),
    ("tin", "2009 Easter Collector Tins", "Two designs: Bella, Jewel. A Mythology promo inside", "(easter,treasures) tin", "easter tin"),
    ("tin", "2009 Holiday Collector Tins", "Two designs: Bella, Sara. A Native Lights promo inside", "2009 (holiday,collector) tin", "2009 holiday tin"),
    ("tin", "2008 Keepsake Tins", "Lunch-box tins with a handle: Bella, Jewel", "(keepsake,lunch) tin", "keepsake tin"),
    ("tin", "2010 Keepsake Tins", "Two designs: Bella, Bella & Sara", "2010 keepsake tin", "keepsake tin"),
    ("gift", "Classic Box Set", "165 cards from Treasures, Royalty and Bella's Ball, 5 jumbo shinies and a poster (2010)", "(\"classic box set\",\"box set\")", "classic box set"),
    ("gift", "Easter baskets", "", "easter basket", "easter basket"),
    ("gift", "Starter sets", "", "(\"starter set\",\"starter kit\")", "starter set"),
    ("gift", "Valentine's Day cards", "", "(valentine,valentines)", "valentine cards"),
    ("binder", "Card albums and portfolios", "", "(binder,album,portfolio)", "card album binder"),
    ("binder", "Ultra PRO portfolio", "", "\"ultra pro\"", "ultra pro portfolio"),
    ("lot", "Card lots", "Bundles of mixed cards", "cards lot", "trading cards lot"),
    ("lot", "Shiny card lots", "", "(shiny,foil,holo) lot", "foil cards lot"),
    ("lot", "Unopened pack lots", "Mixed sets", "(packs,boosters) lot sealed", "booster packs"),
    ("book", "The Bella Sara Ultimate Guide", "", "ultimate guide", "ultimate guide"),
    ("book", "The Ultimate Sticker Collection", "", "ultimate sticker collection", "ultimate sticker collection"),
    ("book", "Harmony's Journey", "Storybook", "harmony's journey", "harmony's journey"),
    ("book", "Shamal's Secret", "Storybook", "shamal's secret", "shamal's secret"),
    ("book", "Thunder's Courage", "Storybook", "thunder's courage", "thunder's courage"),
    ("book", "Fiery Fiona", "Storybook", "fiery fiona", "fiery fiona"),
    ("book", "Jewel's Magic", "Storybook", "jewel's magic", "jewel's magic"),
    ("book", "Nike's Great Race", "Storybook", "nike's great race", "nike's great race"),
    ("book", "Bella's Gift", "Storybook", "bella's gift", "bella's gift"),
    ("book", "Pepper's Quest", "Storybook", "pepper's quest", "pepper's quest"),
    ("book", "Mysterious Farah", "Storybook", "mysterious farah", "mysterious farah"),
    ("book", "Amia and the Ice Gems", "Storybook", "amia ice gems", "amia and the ice gems"),
    ("book", "Coral and the Pearl Diver", "Storybook", "coral pearl diver", "coral and the pearl diver"),
    ("book", "Emma and the Lost Herds", "Storybook", "emma lost herds", "emma and the lost herds"),
    ("book", "Valkrist's Flight", "Storybook", "valkrist's flight", "valkrist's flight"),
    ("book", "Be the Hero: Peregrine and the Crystal Carriage", "", "peregrine crystal carriage", "be the hero peregrine"),
    ("book", "Be the Hero: Treasured Friends", "", "treasured friends", "be the hero treasured friends"),
    ("book", "Native Lights Games & Puzzles Book", "", "native lights puzzles book", "native lights games puzzles"),
    ("book", "Sticker and activity books", "", "(activity,sticker) book", "activity book"),
    ("book", "Friendship Book", "", "friendship book", "friendship book"),
    ("book", "Audiobooks", "", "(audiobook,\"audio book\",cd)", "audiobook"),
    ("toy", "Plush horses", "", "(plush,plushie,stuffed)", "plush horse"),
    ("toy", "Bella Sara Miniatures", "Small horse figures, series 1 to 4", "(mini,miniature,miniatures,figure)", "miniatures"),
    ("toy", "Magical Chibis figurines", "", "chibis (figure,figurine)", "chibis figurine"),
    ("toy", "Toy horses and playsets", "", "(playset,\"toy horse\",doll)", "toy horse"),
    ("game", "Treasure Trot board game", "Comes with the Apuni promo card", "treasure trot", "treasure trot game"),
    ("game", "Jigsaw puzzles", "", "puzzle", "puzzle"),
    ("game", "Nintendo DS game", "", "(\"nintendo ds\",ds) game", "nintendo ds"),
    ("game", "PC game", "", "pc (game,cd-rom)", "pc game"),
    ("game", "Emma's Wings (movie)", "A Bella Sara Tale, on DVD", "(\"emma's wings\",dvd)", "emma's wings dvd"),
    ("other", "Clothes and bags", "", "(shirt,backpack,bag,pajamas,shoes)", "clothing"),
    ("other", "Bedding and room decor", "", "(bedding,blanket,sheets,poster,\"wall decal\")", "bedding"),
    ("other", "Stationery and crafts", "", "(notebook,stationery,pencil,craft,diary)", "stationery"),
    ("other", "Magazines", "Some came with promo cards", "magazine", "magazine"),
]

out = []
for n, (covers, items) in SETS.items():
    k = n * 1000 + 900
    for c in covers:
        k += 1
        out.append([k, n, "pack", "Booster pack", c + " cover", "", "(pack,booster,packs) (sealed,unopened,new,booster)", "booster pack"])
    k = n * 1000 + 950
    for group, name, note in items:
        k += 1
        e, a = WORDS.get(name, ('"' + name.lower() + '"' if name != "Collector album" else "(album,binder,portfolio)", name.lower()))
        out.append([k, n, group, name, "", note, e, a])
for i, (group, name, note, e, a) in enumerate(MORE, 1):
    out.append([99000 + i, 0, group, name, "", note, e, a])
assert len({p[0] for p in out}) == len(out)
with open(os.path.join(HERE, "..", "source", "products.json"), "w", encoding="utf-8") as f:
    f.write("[\n" + ",\n".join(json.dumps(p, ensure_ascii=False) for p in out) + "\n]\n")
print(len(out), "products")
