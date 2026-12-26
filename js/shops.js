// Where to buy: eBay and Amazon, opened at exactly the right search for a card, a product or a whole set. On a phone the
// links open the eBay or Amazon app when it's installed. How eBay's results are ordered, and buy-it-now or auctions, is
// kept in your settings (shopOpts).
import {db, setSetting} from "./store.js";
import {setNow} from "./data.js";

export const SORTS = [["low", "Lowest price", 15], ["best", "Best match", 12], ["ending", "Ending soonest", 1], ["new", "Newly listed", 10]];
export const TYPES = [["all", "Everything"], ["bin", "Buy It Now"], ["auction", "Auctions"]];
export const opts = () => Object.assign({sort: "low", type: "all"}, db.settings.shopOpts || {});
export const setOpt = (k, v) => setSetting("shopOpts", Object.assign(opts(), {[k]: v}));

const tidy = q => q.replace(/\s+/g, " ").trim();
export function ebayUrl(q, o) {
  o = Object.assign(opts(), o || {});
  const u = new URLSearchParams({_nkw: tidy(q), _sacat: "0"});
  if (o.sold) { u.set("LH_Sold", "1"); u.set("LH_Complete", "1"); u.set("_sop", "13"); }   // (what it really sold for, latest first)
  else {
    u.set("_sop", String((SORTS.find(s => s[0] === o.sort) || SORTS[0])[2]));
    if (o.type === "bin") u.set("LH_BIN", "1");
    if (o.type === "auction") u.set("LH_Auction", "1");
  }
  return "https://www.ebay.com/sch/i.html?" + u;
}
export function amazonUrl(q) {
  const u = new URLSearchParams({k: tidy(q)});
  if (opts().sort === "low") u.set("s", "price-asc-rank");
  if (opts().sort === "new") u.set("s", "date-desc-rank");
  return "https://www.amazon.com/s?" + u;
}
// a card's name as sellers write it: no "(version 2)", no commas or "&"
const plainName = n => n.replace(/\([^)]*\)/g, " ").replace(/[&,!?]/g, " ").replace(/\bCongratulations\b/i, "").replace(/\s+/g, " ").trim();
const FOIL = "(shiny,foil,holo,foiled)";
const KIND = {Shiny: FOIL, "Promo Shiny": "promo", Promo: "promo", Lenticular: "lenticular", Sticker: "sticker", Tattoo: "tattoo", Ticket: "ticket", Jumbo: "jumbo", Postcard: ""};
const KIND_PLAIN = {Shiny: "shiny foil", "Promo Shiny": "promo", Promo: "promo", Lenticular: "lenticular", Sticker: "sticker", Tattoo: "tattoo", Ticket: "ticket", Jumbo: "jumbo"};
// what to search for: {ebay, amazon, wide (the same card in any set), pick (listings where you choose the card)}
export function queryFor(p) {
  const s = setNow(p.setNo);
  if (p.kind === "sealed") {
    const set = s ? s.ebay : "";
    return {ebay: tidy("bella sara " + set + " " + p.ebay), amazon: tidy("bella sara " + (s ? s.amazon + " " : "") + p.amazon), wide: null, pick: null};
  }
  const name = plainName(p.name), kind = KIND[p.rarity] == null ? "" : KIND[p.rarity];
  // (promos are mostly sold under their own name, without the set's)
  const set = p.part === "promo" ? "" : s ? s.ebay : "";
  return {ebay: tidy("bella sara " + set + " " + name + " " + kind), amazon: tidy("bella sara " + (s ? s.amazon : "") + " " + name + " " + (KIND_PLAIN[p.rarity] || "") + " card"),
    wide: "bella sara " + name, pick: "bella sara " + (s ? s.ebay : "") + " (choose,pick,select,singles,\"you pick\",\"u pick\")"};
}
// a whole set's searches
export const setQueries = s => ({
  all: {t: "Everything", sub: "Every " + s.name + " listing", ebay: "bella sara " + s.ebay, amazon: "bella sara " + s.amazon},
  pick: {t: "Pick your cards", sub: "Listings where you choose the ones you need", ebay: "bella sara " + s.ebay + " (choose,pick,select,singles,\"you pick\",\"u pick\")"},
  lots: {t: "Card lots", sub: "Bundles: often the cheapest way to fill gaps", ebay: "bella sara " + s.ebay + " (lot,bundle,collection,cards)", amazon: "bella sara " + s.amazon + " cards lot"},
  full: {t: "Complete sets", sub: "", ebay: "bella sara " + s.ebay + " (\"complete set\",\"full set\",\"complete\",\"master set\")", amazon: "bella sara " + s.amazon + " complete set"},
  shiny: {t: "Shinies", sub: "", ebay: "bella sara " + s.ebay + " " + FOIL, amazon: "bella sara " + s.amazon + " shiny foil"}
});
// a link you've found, tidied: which shop it is, and its address without the tracking (null: not a link)
export function readLink(text) {
  const m = /https?:\/\/[^\s"'<>]+/i.exec(String(text || ""));
  if (!m) return null;
  let u;
  try { u = new URL(m[0]); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (/(^|\.)ebay\./.test(host)) { const id = /\/itm\/(?:[^/]*\/)?(\d{9,})/.exec(u.pathname); return {shop: "eBay", url: id ? "https://www.ebay.com/itm/" + id[1] : u.href}; }
  if (/(^|\.)amazon\.|(^|\.)a\.co$|(^|\.)amzn\./.test(host)) { const id = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i.exec(u.pathname); return {shop: "Amazon", url: id ? "https://www.amazon.com/dp/" + id[1].toUpperCase() : u.href}; }
  return {shop: host, url: u.href};
}
