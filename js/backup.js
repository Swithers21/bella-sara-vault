// A copy of everything you keep, as one file; and bringing one back in (or the collection file made from your tracker).
// Nothing here is ever replaced by something older: each record keeps the newer of the two.
import {db, everything, takeIn, STORE_NAMES, sharedSettings, takeInSettings, takeInWorth, touched} from "./store.js";
import {merge} from "./sync.js";
import {isPictureFile, takePictures} from "./pics.js";
import {plural, today} from "./ui.js";

export const APP = "Bella Sara Vault";
export function backupNow() {
  const stores = {};
  for (const s of STORE_NAMES) if (s !== "photos") stores[s] = everything(s);
  return {app: APP, format: 1, saved: new Date().toISOString(), stores, settings: sharedSettings(), worth: db.worth};
}
export async function saveBackup() {
  const blob = new Blob([JSON.stringify(backupNow())], {type: "application/json"}), name = "Bella Sara Vault backup " + today() + ".json";
  const file = typeof File === "function" ? new File([blob], name, {type: "application/json"}) : null;
  // (a phone: its share sheet, to put it in Files or Drive; a computer: a download)
  if (file && navigator.canShare && navigator.canShare({files: [file]}) && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({files: [file]}); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// a file chosen in Settings: your pictures, a backup, or a collection file. Says in words what came in
export async function takeFile(file, onStep) {
  if (await isPictureFile(file)) return plural(await takePictures(file, onStep), "card picture") + " added";
  let o = null;
  try { o = JSON.parse(await file.text()); } catch (e) { /* (below) */ }
  return takeCollection(o);
}
export function takeCollection(o) {
  if (!o || o.app !== APP || !o.stores) throw new Error("That isn't a Bella Sara Vault file.");
  const said = [], words = {items: "card", lists: "set or checklist", wants: "want", values: "value", finds: "saved listing"};
  for (const s of STORE_NAMES) {
    const recs = Array.isArray(o.stores[s]) ? o.stores[s].filter(r => r && r.id) : [];
    if (s === "photos" || !recs.length) continue;
    const fresh = merge(everything(s), recs).toHere;
    takeIn(s, fresh);
    const n = fresh.filter(r => !r.gone).reduce((t, r) => t + (s === "items" ? r.qty || 1 : 1), 0);
    if (n && words[s]) said.push(plural(n, words[s], s === "lists" ? "sets and checklists" : undefined));
  }
  if (o.settings) takeInSettings(o.settings);
  if (o.worth) takeInWorth(o.worth);
  touched();
  return said.length ? "Added " + said.join(", ") : "Everything in that file is here already";
}
