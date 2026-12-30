# Bella Sara Vault

A private, fan-made collection app: every Bella Sara card, sticker and promo in all 21 sets, what the collection is worth,
set trackers that flip like a binder, and where to buy what's missing. Not connected with the makers of Bella Sara.

- **The app**: `index.html`, `app.css`, `js/`, `vendor/`, `fonts/`, `icons/`. No build step; `sw.js` makes it work offline.
- **The card list**: `source/cards.json` (from the Master Set Tracker sheet, by `tools/from_tracker.py`) and
  `source/products.json`. `tools/build_data.py` turns them into `data/`.
- **Locked**: `locked/` holds the card pictures and the starting collection, encrypted by `tools/lock_files.py`. The app
  opens them with a code, which is never in here. Nobody's collection or pictures are in here any other way.
- **The tracker**: `js/tracker.js` reads how many of each card the Google Sheet says, straight from Google (the sheet has
  to be open to anyone with its link; which one it is comes locked too). It never writes to it. `js/bulk.js` keeps one of
  each card in its place and sends extras to Bulk.
- **Google sign-in**: `js/google.js` says which Google project the app signs in with. The collection is kept in the Drive
  of whoever signs in.
- **eBay's live listings**: once eBay approves an account for its Buy API, add the secrets `EBAY_CLIENT_ID` and
  `EBAY_CLIENT_SECRET` (Settings > Secrets and variables > Actions) and `tools/update_ebay.py` runs four times a day. Until
  then the shop opens eBay's own search.
- **Tests**: `pip install playwright`, then `python -m unittest discover -s tests`.

Every push to `main` builds, tests and publishes the website (Settings > Pages > Source: GitHub Actions).
