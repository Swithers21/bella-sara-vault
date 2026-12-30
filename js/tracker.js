// Following the Master Set Tracker, the Google Sheet: how many of each card it says (its Have box and Qty column) shows
// here. It's read when the app opens, when you come back to it, and when you ask; nothing here is ever written to the sheet.
//   A card's number is its Qty, or 1 when it's checked with no Qty. What the sheet said last time is kept (and synced), so
//   only what's changed there changes here: cards you add or take out in the app are left alone.
// The sheet has to be open to anyone with its link ("Viewer"); which sheet it is comes locked, with the pictures
// (locked/: {id, tabs: [[set, tab]], base: {card: how many it said when the starting collection was made}}).
import {useState, useEffect, toast, plural} from "./ui.js";
import {db, setSetting, subscribe} from "./store.js";
import {cardsOfSet, info as dataInfo, ready as dataReady} from "./data.js";
import {openLocked, haveCode} from "./locked.js";
import {followCounts, sendExtras, bulkOn} from "./bulk.js";
import {syncOn, syncedNow, onSync, reachable} from "./sync.js";

const KEY = "bsv.tracker", EVERY = 3 * 60000, MANY = 10;   // (more than this many copies going at once: asked first)
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } };
const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* (storage off) */ } };

// what Settings shows: {state: "off" | "none" (no code yet) | "looking" | "on" | "shut" (can't be opened) | "offline" | "ask", last, odd: [rows no card matches], fewer}
let now = {state: "none", last: read().last || null, odd: read().odd || [], fewer: 0, link: ""};
const subs = new Set();
const say = o => { now = Object.assign({}, now, o); subs.forEach(f => f()); };
export function useTracker() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(v => v + 1); subs.add(f); return () => subs.delete(f); }, []);
  return now;
}
export const following = () => db.settings.tracker !== "off";
export function setFollowing(on) { setSetting("tracker", on ? "on" : "off"); if (on) check(true); else say({state: "off"}); }

// ---------- reading a tab ----------
export function readCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
const GRADES = {"near mint": "NM", "mint": "NM", "lightly played": "LP", "moderately played": "MP", "heavily played": "HP", "damaged": "DMG"};
const plain = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
// a tab's rows: [{num, name, type, cond, n}], wherever its headings are; null when it isn't a check list
export function readTab(text) {
  const rows = readCsv(text), at = rows.findIndex(r => { const c = r.map(plain); return c.includes("have") && c.includes("name") && c.includes("type"); });
  if (at < 0) return null;
  const head = rows[at].map(plain), col = (...names) => names.map(n => head.indexOf(n)).find(i => i >= 0) ?? -1;
  const have = col("have"), num = col("#", "number"), name = col("name"), type = col("type"), cond = col("condition"), qty = col("qty", "quantity");
  const get = (r, i) => i < 0 ? "" : String(r[i] || "").trim();
  return rows.slice(at + 1).filter(r => get(r, name) && get(r, type)).map(r => {
    const q = Math.floor(+get(r, qty).replace(/[^0-9.]/g, "") || 0);
    return {num: get(r, num), name: get(r, name), type: get(r, type), cond: GRADES[plain(get(r, cond))] || "NM", n: q > 0 ? Math.min(q, 9999) : plain(get(r, have)) === "true" ? 1 : 0};
  });
}
// which card each row is: by its number, name and type; else its number and type; else, the ones left over of a type, in order
export function matchRows(rows, cards) {
  const out = new Map(), left = new Set(cards);
  const pass = key => {
    const by = new Map();
    for (const p of left) { const k = key(p.number, p.name, p.rarity); by.set(k, by.has(k) ? null : p); }
    for (const r of rows) if (!out.has(r)) { const p = by.get(key(r.num, r.name, r.type)); if (p && left.has(p)) { out.set(r, p); left.delete(p); } }
  };
  pass((num, name, type) => [num, name, type].map(plain).join("|"));
  pass((num, name, type) => plain(num) ? [num, type].map(plain).join("|") : "?" + name);
  const kinds = new Set(rows.filter(r => !out.has(r)).map(r => plain(r.type)));
  for (const k of kinds) {
    const a = rows.filter(r => !out.has(r) && plain(r.type) === k), b = [...left].filter(p => plain(p.rarity) === k);
    if (a.length === b.length) a.forEach((r, i) => { out.set(r, b[i]); left.delete(b[i]); });
  }
  return out;
}

// ---------- looking ----------
async function which() {
  const kept = read();
  if (kept.id) return kept;
  const got = await openLocked("tracker");
  if (!got) return null;
  const o = Object.assign(read(), JSON.parse(got));
  keep(o);
  return o;
}
let running = null, pending = null;
export function check(asked) {
  if (running) return running;
  if (!following()) { say({state: "off"}); return Promise.resolve(); }
  if (!haveCode()) { say({state: "none"}); return Promise.resolve(); }
  // (with sync on, what the other device already took from the sheet has to be here first)
  if (syncOn() && !syncedNow()) { say({state: "waiting"}); return Promise.resolve(); }
  if (!asked && now.at && Date.now() - now.at < EVERY) return Promise.resolve();
  say({state: "looking"});
  running = look(asked).catch(e => say({state: "trouble", error: e.message || String(e)})).finally(() => { running = null; });
  return running;
}
async function look(asked) {
  await dataReady;
  const t = await which();
  if (!t || !dataInfo.ready) { say({state: "none"}); return; }
  const link = "https://docs.google.com/spreadsheets/d/" + t.id + "/edit";
  const tabs = t.tabs.slice(), texts = new Map();
  await Promise.all([1, 2, 3, 4, 5, 6].map(async () => {
    for (let x; (x = tabs.shift());) try {
      const r = await fetch("https://docs.google.com/spreadsheets/d/" + t.id + "/export?format=csv&gid=" + x[1], {credentials: "omit", cache: "no-store"});
      if (r.ok) texts.set(x[0], await r.text());
    } catch (e) { if (!texts.size) tabs.length = 0; }   // (shut, or no connection: no use asking for the others)
  }));
  if (!texts.size) { say({state: await reachable(4000) ? "shut" : "offline", link, at: Date.now()}); return; }
  const said = Object.assign({}, db.settings.trackerSaid || t.base), changes = [], odd = [];
  for (const [no, text] of texts) {
    const rows = readTab(text);
    if (!rows) continue;
    const cards = matchRows(rows, cardsOfSet(no));
    for (const r of rows) {
      const p = cards.get(r);
      if (!p) { odd.push([no, [r.num, r.name, r.type].filter(Boolean).join(" ")]); continue; }
      const from = said[p.id] || 0;
      if (r.n === from) continue;
      changes.push({pid: p.id, from, to: r.n, cond: r.cond});
      if (r.n) said[p.id] = r.n; else delete said[p.id];
    }
  }
  const last = new Date().toISOString();
  keep(Object.assign(read(), {last, odd: odd.slice(0, 40)}));
  const would = followCounts(changes, true);
  if (would.taken > MANY) { pending = {changes, said}; say({state: "ask", fewer: would.taken, last, odd, link, at: Date.now()}); return; }
  pending = null;
  say({state: "on", last, odd, link, at: Date.now()});
  apply(changes, said, asked);
}
function apply(changes, said, asked) {
  if (!changes.length) { if (asked) toast("Nothing new in the tracker"); return; }
  const got = followCounts(changes);
  setSetting("trackerSaid", said);
  const words = [got.added ? plural(got.added, "copy", "copies") + " added" + (got.bulk ? ", " + (got.bulk === got.added ? "" : got.bulk + " of them ") + "in Bulk" : "") : "", got.taken ? plural(got.taken, "copy", "copies") + " taken out" : ""].filter(Boolean).join("; ");
  if (words) toast("From the tracker: " + words, got.undo); else if (asked) toast("Nothing new in the tracker");
}
// a lot of copies gone from the sheet at once: taken out here too, or kept (and not asked about again)
export function answer(yes) {
  if (!pending) return;
  const {changes, said} = pending;
  pending = null;
  say({state: "on", fewer: 0});
  apply(yes ? changes : changes.filter(c => c.to > c.from), said, false);
  if (!yes) setSetting("trackerSaid", said);
}

// ---------- when: on opening (once synced), and coming back to the app ----------
export function startTracker() {
  const go = () => {
    // (the first time this is on, extras already here go to Bulk, once for the whole collection)
    if (bulkOn() && !db.settings.bulkDone && dataInfo.ready && (!syncOn() || syncedNow())) {
      const got = sendExtras();
      setSetting("bulkDone", "yes");
      if (got.n) toast("Moved " + plural(got.n, "extra copy", "extra copies") + " to Bulk", got.undo);
    }
    check(false);
  };
  dataReady.then(go);
  onSync(go);
  let code = haveCode();
  subscribe(() => { const c = haveCode(); if (c !== code) { code = c; if (c) go(); } });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") go(); });
}
