// Extras go to Bulk: of each card, one copy is kept where you say (a binder, say) and any more go to a place called Bulk
// by themselves, as they're added here or arrive from the tracker (tracker.js). Moved somewhere else afterwards, a copy
// stays where you put it. Packs, boxes and the rest are left alone. Can be turned off in Settings (for every device).
import {db, put, remove} from "./store.js";
import {uid} from "./ui.js";
import {productNow, CONDITIONS} from "./data.js";

export const BULK = "Bulk";
export const bulkOn = () => db.settings.bulk !== "off";
export const inBulk = c => String(c.place || "").trim().toLowerCase() === "bulk";
const bulky = pid => { const p = productNow(pid); return !!p && p.kind !== "sealed"; };
const grade = c => { const i = CONDITIONS.findIndex(([k]) => k === c.cond); return i < 0 ? 99 : i; };
const alike = (a, b) => a.cond === b.cond && (a.paid ?? null) === (b.paid ?? null);

// changes to copies worked out together, then made in one go, with one Undo
class Changes {
  constructor() {
    this.by = new Map();                      // (card: its copies, as they'll be)
    this.was = new Map();
    for (const c of db.items) { if (!this.by.has(c.pid)) this.by.set(c.pid, []); this.by.get(c.pid).push(Object.assign({}, c)); this.was.set(c.id, c); }
  }
  of(pid) { if (!this.by.has(pid)) this.by.set(pid, []); return this.by.get(pid); }
  total(pid) { return this.of(pid).reduce((t, c) => t + c.qty, 0); }
  kept(pid) { return this.of(pid).filter(c => !inBulk(c)).reduce((t, c) => t + c.qty, 0); }
  // n copies like c, in a place: onto the same ones there, or as a record of their own (its name worked out from the card,
  // so two devices that do the same thing before they've synced end up with the same one, not two)
  add(c, n, place, name) {
    const mine = this.of(c.pid), key = String(place || "").trim().toLowerCase(), there = mine.find(x => String(x.place || "").trim().toLowerCase() === key && alike(x, c));
    if (there) { there.qty += n; return; }
    const id = name && !this.was.has(name) && !mine.some(x => x.id === name) ? name : uid();
    mine.push(Object.assign({note: "", paid: null}, c, {id, qty: n, place: place || "", added: c.added || new Date().toISOString()}));
  }
  toBulk(c, n) { this.add(c, n, BULK, ["bulk", c.pid].concat(c.cond === "NM" ? [] : c.cond, c.paid != null ? c.paid : []).join("-")); }
  // of a card: one stays (the one in a place of its own, else the best), the rest to Bulk: how many went
  sort(pid) {
    const out = this.of(pid).filter(c => !inBulk(c) && c.qty > 0).sort((a, b) => !a.place - !b.place || grade(a) - grade(b) || String(a.added).localeCompare(String(b.added)));
    let went = 0;
    out.forEach((c, i) => { const n = i ? c.qty : c.qty - 1; if (n > 0) { c.qty -= n; this.toBulk(c, n); went += n; } });
    return went;
  }
  // n copies fewer: from Bulk first, the best copy last
  take(pid, n) {
    for (const c of this.of(pid).slice().sort((a, b) => inBulk(b) - inBulk(a) || grade(b) - grade(a))) { const k = Math.min(n, c.qty); c.qty -= k; n -= k; }
  }
  save() {
    const puts = [], gone = [];
    for (const c of [...this.by.values()].flat()) {
      const was = this.was.get(c.id);
      if (c.qty <= 0) { if (was) gone.push(c.id); } else if (!was || was.qty !== c.qty) puts.push(c);
    }
    const undos = [];
    if (puts.length) undos.push(put("items", puts));
    if (gone.length) undos.push(remove("items", gone));
    return () => undos.reverse().forEach(u => u());
  }
}

// copies added by hand: the first where you said, any more to Bulk (unless you've said where these go: chosen).
// Returns {bulk: how many went there, undo}
export function addCopies(c, n, chosen) {
  const w = new Changes(), split = bulkOn() && bulky(c.pid) && !chosen && !inBulk(c);
  const first = split ? Math.min(n, w.kept(c.pid) ? 0 : 1) : n;
  if (first) w.add(c, first, c.place);
  if (n > first) w.toBulk(c, n - first);
  return {bulk: n - first, undo: w.save()};
}
// (another of this card, added now, goes to Bulk)
export const nextToBulk = pid => bulkOn() && bulky(pid) && db.items.some(c => c.pid === pid && c.qty > 0 && !inBulk(c));
// how many copies are extras that aren't in Bulk
export const loose = () => {
  const m = new Map();
  for (const c of db.items) if (!inBulk(c) && bulky(c.pid)) m.set(c.pid, (m.get(c.pid) || 0) + c.qty);
  return [...m.values()].reduce((t, n) => t + Math.max(0, n - 1), 0);
};
export function sendExtras() {
  const w = new Changes();
  let n = 0;
  for (const pid of [...w.by.keys()]) if (bulky(pid)) n += w.sort(pid);
  return {n, undo: w.save()};
}
// from the tracker: [{pid, from, to, cond}] (how many it said before, and says now). More there: brought up to it; fewer:
// down to it. Returns {added, bulk, taken, undo}; look: only say what would happen
export function followCounts(list, look) {
  const w = new Changes();
  let added = 0, bulk = 0, taken = 0;
  for (const {pid, from, to, cond} of list) {
    const have = w.total(pid);
    if (to > from && have < to) {
      const c = {pid, cond: cond || "NM", paid: null, place: "", note: ""};
      let n = to - have;
      added += n;
      if (!bulkOn() || !w.kept(pid)) { const first = bulkOn() ? 1 : n; w.add(c, first, "", "start-" + pid); n -= first; }
      if (n) { w.toBulk(c, n); bulk += n; }
    } else if (to < from && have > to) { taken += have - to; w.take(pid, have - to); }
  }
  return {added, bulk, taken, undo: look ? null : w.save()};
}
