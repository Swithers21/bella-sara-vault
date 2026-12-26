// Every Bella Sara card, sticker, promo and product (data/catalog.json, made by tools/build_data.py), and what they're
// worth. Things come back as
//   {id, setNo, setName, setCode, setDate, theme, name, number, rarity (its type: Regular, Shiny, Sticker...), kind: card|sealed,
//    part: card|shiny|promo|extra (which part of a master set it is), value, src (where the value is from), detail, note}
//   and for products (packs, boxes, tins, books...): {group, cover, note, ebay, amazon (what to search for)}
import {useState, useEffect} from "./ui.js";
import {db} from "./store.js";
import {THEMES} from "./looks.js";

const base = new URL("data/", document.baseURI);
async function getJSON(name, v) {
  const r = await fetch(new URL(name + (v ? "?v=" + v : ""), base), {cache: v ? "force-cache" : "no-store"});
  if (!r.ok) throw new Error(name + ": " + r.status);
  return r.json();
}
const SRC = {S: "Sold", L: "Listed", E: "Estimate"};
const SHINY = new Set(["Shiny", "Lenticular"]), PROMO = new Set(["Promo", "Promo Shiny"]);
const EXTRA = new Set(["Sticker", "Tattoo", "Ticket", "Insert", "Bonus", "Bonus Horse", "Bonus Treasure", "Postcard", "Jumbo"]);
export const partOf = type => SHINY.has(type) ? "shiny" : PROMO.has(type) ? "promo" : EXTRA.has(type) ? "extra" : "card";
export const PARTS = [["shiny", "Shinies"], ["promo", "Promos"], ["extra", "Extras"]];

const byId = new Map();
let SETS = [], CARDS = [], PRODUCTS = [], LIVE = null;
export let info = {ready: false, error: null};
let infoVersion = 0;
const subs = new Set();
const YEARS = d => String(d || "").slice(0, 4);
function take(cat, live) {
  byId.clear();
  SETS = cat.sets.map(([no, name, code, date, ebay, amazon]) => ({id: no, no, i: no, name, code, date, year: YEARS(date), ebay, amazon, theme: (THEMES[no - 1] || {}).id, cards: 0}));
  const setOfNo = new Map(SETS.map(s => [s.no, s]));
  CARDS = cat.cards.map(([id, number, name, t, value, src, detail, note]) => {
    const s = setOfNo.get(Math.floor(id / 1000)), rarity = cat.types[t];
    s.cards++;
    return {id, setNo: s.no, setName: s.name, setCode: s.code, setDate: s.date, theme: s.theme, name, number, rarity, kind: "card", part: partOf(rarity), value, src: SRC[src] || "", detail, note, valued: cat.valued};
  });
  PRODUCTS = cat.products.map(([id, no, group, name, cover, note, ebay, amazon]) => {
    const s = setOfNo.get(no);
    return {id, setNo: no, setName: s ? s.name : "Everything else", setCode: s ? s.code : "", setDate: s ? s.date : "", theme: s ? s.theme : null, name: s ? s.name + " " + name.charAt(0).toLowerCase() + name.slice(1) + (cover ? " (" + cover + ")" : "") : name,
      short: name, number: "", rarity: GROUP_NAME[group] || "Product", kind: "sealed", part: "product", group, cover, note, ebay, amazon, value: null, src: "", detail: ""};
  });
  for (const p of CARDS) byId.set(p.id, p);
  for (const p of PRODUCTS) byId.set(p.id, p);
  LIVE = live && live.sets ? live : null;
}
export const GROUPS = [["pack", "Booster packs"], ["blister", "Blister packs"], ["box", "Booster boxes"], ["case", "Cases"], ["value", "Value and gift boxes"], ["gift", "Gift and box sets"], ["tin", "Tins"], ["lot", "Card lots"],
  ["binder", "Binders and albums"], ["book", "Books"], ["toy", "Toys and figures"], ["game", "Games, puzzles and movies"], ["other", "Clothes, decor and the rest"]];
const GROUP_NAME = {pack: "Booster pack", blister: "Blister pack", box: "Booster box", case: "Case", value: "Gift box", gift: "Gift set", tin: "Tin", lot: "Card lot", binder: "Binder", book: "Book", toy: "Toy", game: "Game", other: "Merchandise"};
export const ready = (async () => {
  let known = null;
  try { known = JSON.parse(localStorage.getItem("bsv.dataVersion") || "null"); } catch (e) { /* (none) */ }
  try {
    let v = null;
    try { v = await getJSON("version.json"); } catch (e) { v = known; }   // (offline: the last copy kept)
    if (!v) throw new Error("no connection yet");
    const [cat, live] = await Promise.all([getJSON("catalog.json", v.catalog), v.listings ? getJSON("listings.json", v.listings).catch(() => null) : null]);
    take(cat, live);
    try { localStorage.setItem("bsv.dataVersion", JSON.stringify(v)); } catch (e) { /* (storage off) */ }
    info = {ready: true, error: null, valued: cat.valued, sets: SETS.length, cards: CARDS.length, products: PRODUCTS.length, live: liveAt()};
  } catch (e) { info = {ready: false, error: e.message}; }
  infoVersion++;
  subs.forEach(f => f());
  return info;
})();
export function useDataInfo() {
  const [, force] = useState(0);
  const seen = infoVersion;   // (loaded between drawing and listening: drawn again)
  useEffect(() => { const f = () => force(v => v + 1); subs.add(f); if (infoVersion !== seen) f(); return () => subs.delete(f); }, []);
  return info;
}
// (everything's in memory once it's loaded: these answer straight away)
export const productNow = id => byId.get(+id) || null;
export const useProducts = () => { useDataInfo(); return byId; };
export async function products(ids) { await ready; return ids.map(productNow); }
export const setsNow = () => SETS;
export const setNow = no => SETS.find(s => s.no === +no) || null;
export async function sets() { await ready; return SETS; }
export const cardsOfSet = no => CARDS.filter(p => p.setNo === +no);
export const productsOfSet = no => PRODUCTS.filter(p => p.setNo === +no);

// ---------- names: "Bella & Jewel" is Bella and Jewel; "Jewel (version 2)" is Jewel ----------
const plain = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2019]/g, "'");
const horses = name => plain(name).replace(/\([^)]*\)/g, " ").replace(/\b(postcard|promo|carousel|card)\b/g, " ").split(/\s*(?:&|,|\band\b)\s*/).map(s => s.trim()).filter(Boolean);
// a card's other versions: the same horse (or character) in any set
export async function printings(id) {
  await ready;
  const p = byId.get(+id);
  if (!p || p.kind !== "card") return [];
  const mine = new Set(horses(p.name));
  const same = CARDS.filter(q => q.id !== p.id && horses(q.name).some(h => mine.has(h)));
  // (the same picture's other finish first, then set by set)
  return same.sort((a, b) => (b.setNo === p.setNo) - (a.setNo === p.setNo) || a.setNo - b.setNo || a.id - b.id);
}
// ---------- searching: every word somewhere in the name, number, type or set ("bella royalty shiny", "s12 treasures") ----------
const wordsOf = p => p.words || (p.words = {name: plain(p.name), rest: plain([p.setName, p.setCode, p.rarity, p.note, p.cover].filter(Boolean).join(" ")), num: plain(p.number)});
function hit(p, words) {
  const w = wordsOf(p);
  let rank = 0;
  for (const t of words) {
    const bare = w.num.split("/")[0];
    if (/\d/.test(t) && (t === w.num || t === bare || (/^\d+$/.test(t) && bare.replace(/^[a-z]+/, "") === String(+t)))) { rank += 1; continue; }
    if (w.name === t) rank += 0; else if ((" " + w.name).includes(" " + t)) rank += 1; else if ((" " + w.rest).includes(" " + t)) rank += 2; else if (t.length > 2 && w.name.includes(t)) rank += 3; else return -1;
  }
  return rank;
}
export async function search(q, opts) {
  await ready;
  const words = plain(q).replace(/[^a-z0-9'/&! ]+/g, " ").split(/\s+/).filter(t => t && t !== "&");
  if (!words.length) return {sets: [], items: []};
  const limit = (opts && opts.limit) || 60, out = [], from = opts && opts.cards ? CARDS : CARDS.concat(PRODUCTS);
  for (const p of from) { const r = hit(p, words); if (r >= 0) out.push([r + (p.kind === "sealed" ? 0.5 : 0), p]); }
  out.sort((a, b) => a[0] - b[0] || a[1].setNo - b[1].setNo || a[1].id - b[1].id);
  const t = plain(q).trim();
  return {sets: SETS.filter(s => t.length > 2 && plain(s.name).includes(t)), items: out.slice(0, limit).map(x => x[1]), total: out.length};
}
// ---------- checklists built from rules: {words (a horse's name), types, sets} ----------
export async function ruleCards(rules) {
  await ready;
  const r = rules || {}, names = String(r.words || "").split(",").map(s => plain(s).trim()).filter(Boolean), types = new Set(r.rarities || []), nos = new Set((r.sets || []).map(Number));
  if (!names.length && !types.size && !nos.size) return {items: [], total: 0, cards: 0};
  const has = p => !names.length || names.some(n => (" " + plain(p.name).replace(/[(),&!]/g, " ").replace(/\s+/g, " ") + " ").includes(" " + n + " "));
  const items = CARDS.filter(p => has(p) && (!types.size || types.has(p.rarity)) && (!nos.size || nos.has(p.setNo)));
  return {items, total: items.length, cards: new Set(items.map(p => plain(p.name))).size};
}
export async function rarityCounts() { await ready; const m = new Map(); for (const p of CARDS) m.set(p.rarity, (m.get(p.rarity) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }

// ---------- what things are worth ----------
// Your own value for a card, if you've set one (db.values: {id: "v" + pid, pid, v, at, was: [[day, value]]}); else the
// tracker's: what it last sold for on eBay, what it's listed at, or an estimate from cards like it.
export const ownValue = pid => db.values.find(x => x.pid === +pid) || null;
export function priceOf(p) {
  if (!p) return null;
  const mine = ownValue(p.id);
  if (mine) return {m: mine.v, src: "Yours", at: mine.at, was: mine.was || []};
  return p.value != null ? {m: p.value, src: p.src, at: p.valued, detail: p.detail} : null;
}
export const PRICE_WORDS = {Sold: "Last eBay sales", Listed: "eBay asking prices", Estimate: "Estimate", Yours: "Your value"};
export const priceFrom = (p, pr) => !pr ? "No price yet" : PRICE_WORDS[pr.src] || "";
// played copies are worth less than near mint ones (the values are for near mint)
export const CONDITIONS = [["NM", "Near Mint", 1], ["LP", "Lightly Played", .8], ["MP", "Moderately Played", .6], ["HP", "Heavily Played", .4], ["DMG", "Damaged", .2]];
const cond = c => CONDITIONS.find(x => x[0] === c) || CONDITIONS[0];
export const condFactor = c => cond(c)[2];
export const condName = c => cond(c)[1];
export function copyValue(item, p) { const pr = priceOf(p); return pr ? pr.m * (p.kind === "sealed" ? 1 : condFactor(item.cond)) : null; }

// ---------- sets and order ----------
export const setOf = p => p.setName || "";
export const RARITY_ORDER = ["Promo Shiny", "Promo", "Lenticular", "Jumbo", "Shiny", "Rare", "Energy", "Friend", "Toy", "Character", "Story", "Room", "Castle", "Regular", "Common", "Postcard",
  "Bonus Treasure", "Bonus Horse", "Bonus", "Sticker", "Tattoo", "Ticket", "Insert"];
export function rarityRank(r) { const i = RARITY_ORDER.indexOf(r || ""); return i >= 0 ? i : RARITY_ORDER.length; }
export const inSet = (a, b) => a.setNo - b.setNo || a.id - b.id;
// [{p, ...}] grouped by set, the newest set first (things that belong to no set, last): [{name, date, items}]
export function bySet(list) {
  const groups = new Map();
  for (const x of list) {
    const k = setOf(x.p);
    if (!groups.has(k)) groups.set(k, {name: k, no: x.p.setNo, date: x.p.setDate || "", items: []});
    groups.get(k).items.push(x);
  }
  return [...groups.values()].map(g => (g.items.sort((a, b) => inSet(a.p, b.p)), g)).sort((a, b) => b.no - a.no);
}

// ---------- what's for sale on eBay right now (when eBay is connected: tools/update_ebay.py) ----------
// {at, sets: {set number: [{id, t (title), p (price), s (shipping), u (address), i (picture), c (condition), a (auction?), n (bids), e (ends), m ([card ids it matches])}]}}
// (only while they're fresh: a day old at most; an auction that's over is gone)
const fresh = () => LIVE && Date.now() - Date.parse(LIVE.at) < 864e5;
const onNow = x => !x.e || Date.parse(x.e) > Date.now();
export const liveAt = () => fresh() ? LIVE.at : null;
export const liveFor = no => fresh() ? (LIVE.sets[no] || []).filter(onNow) : [];
export function liveSearch(q) {
  const words = plain(q).split(/\s+/).filter(Boolean), seen = new Set();
  return !fresh() || !words.length ? [] : Object.keys(LIVE.sets).flatMap(liveFor).filter(x => { const t = " " + plain(x.t); return !seen.has(x.id) && words.every(w => t.includes(" " + w)) && seen.add(x.id); });
}
export const liveForCard = p => LIVE && p ? liveFor(p.setNo).filter(x => (x.m || []).includes(p.id)) : [];
