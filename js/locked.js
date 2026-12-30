// The card pictures and the starting collection, kept on the website locked (locked/, made by tools/lock_files.py): anyone
// can visit the site, but only someone with the code can open them. Typed once: this device fetches and opens them all,
// and with sync on the code goes to your other devices through your own Google Drive, so they fetch theirs by themselves.
//   locked/index.json {v, salt, iter, check, start (the collection), tracker (which sheet it is), pics (how many), parts: [[file, pictures, its fingerprint]]}
//   each file: 12 bytes for the lock, then a picture file (pics.js) locked with AES-GCM, its own name part of the lock
import {useState, useEffect} from "./ui.js";
import {db, setSetting, subscribe} from "./store.js";
import {takePictures, picCount, dropPictures, picsStillHere} from "./pics.js";
import {takeCollection} from "./backup.js";

const KEY = "bsv.files";                      // {code, done: [fingerprints], start: true, off: true (pictures taken away on purpose)}
const base = new URL("locked/", document.baseURI);
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; } };
const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* (storage off) */ } };
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let now = {state: "idle", done: 0, of: 0, error: ""};
const subs = new Set();
const say = o => { now = Object.assign({}, now, o); subs.forEach(f => f()); };
export function useFiles() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(v => v + 1); subs.add(f); return () => subs.delete(f); }, []);
  return Object.assign({code: read().code || ""}, now);
}
// a code as it's written: capitals, in fours; an O for a 0 or an I or L for a 1 is understood
export const tidyCode = s => (String(s || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "").match(/.{1,4}/g) || []).join("-");

async function getIndex() {
  let r;
  try { r = await fetch(new URL("index.json", base), {cache: "no-store"}); } catch (e) { throw new Error("No connection just now. Try again in a moment."); }
  if (!r.ok) throw new Error("The website has no locked files just now.");
  return r.json();
}
async function keyFor(index, code) {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(tidyCode(code).replace(/-/g, "")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name: "PBKDF2", hash: "SHA-256", salt: bytes(index.salt), iterations: index.iter}, raw, {name: "AES-GCM", length: 256}, false, ["decrypt"]);
}
const open = (key, name, buf) => crypto.subtle.decrypt({name: "AES-GCM", iv: buf.slice(0, 12), additionalData: new TextEncoder().encode(name)}, key, buf.slice(12));
async function getFile(key, name) {
  const r = await fetch(new URL(name, base), {cache: "no-store"});
  if (!r.ok) throw new Error("A file didn't come through (" + r.status + ").");
  return open(key, name, await r.arrayBuffer());
}

// the code typed in: is it right? Then the collection straight away, and the pictures after it (they carry on by themselves).
// Says in words what came in
export async function unlock(typed) {
  const code = tidyCode(typed), index = await getIndex(), key = await keyFor(index, code);
  try { await open(key, "check", bytes(index.check).buffer); } catch (e) { throw new Error("That code isn't right. Check it and try again."); }
  const kept = read();
  keep(Object.assign(kept.code === code ? kept : {}, {code, off: false}));
  let said = "Unlocked";
  if (index.start && !read().start) {
    said = takeCollection(JSON.parse(new TextDecoder().decode(await getFile(key, index.start))));
    keep(Object.assign(read(), {start: true}));
  }
  if (db.settings.filesCode !== code) setSetting("filesCode", code);   // (to your other devices, when sync is on)
  carryOn(index, key);
  return said;
}

// the offline helper (sw.js) hands the pictures to the page: on a first visit it's a moment behind, so they wait for it
function helper() {
  const sw = navigator.serviceWorker;
  if (!sw || sw.controller) return Promise.resolve();
  return new Promise(res => { const k = setTimeout(res, 15000); sw.addEventListener("controllerchange", () => { clearTimeout(k); res(); }, {once: true}); });
}
// the pictures not here yet: fetched a part at a time, so a dropped connection only costs the part it was on
let running = null;
export function carryOn(index, key) {
  if (running) return running;
  const kept = read();
  if (!kept.code || kept.off || !("caches" in window) || !(crypto && crypto.subtle)) return Promise.resolve();
  running = (async () => {
    index = index || await getIndex();
    const done = new Set(kept.done || []), left = index.parts.filter(p => !done.has(p[2]));
    if (!left.length) { say({state: "idle"}); return; }
    key = key || await keyFor(index, kept.code);
    await helper();
    let n = index.pics - left.reduce((t, p) => t + p[1], 0);
    say({state: "getting", done: n, of: index.pics, error: ""});
    for (const [name, count, mark] of left) {
      let buf = null;
      for (let go = 0; !buf; go++) try { buf = await getFile(key, name); } catch (e) { if (go === 2 || e.name === "OperationError") throw e; await new Promise(r => setTimeout(r, 1500 * (go + 1))); }
      if (read().off) { say({state: "idle"}); return; }
      await takePictures(new Blob([buf]));
      done.add(mark);
      keep(Object.assign(read(), {done: [...done]}));
      n += count;
      say({done: n});
    }
    say({state: "idle"});
  })().catch(e => say({state: "trouble", error: e.name === "OperationError" ? "The code has changed. Type the new one in Settings." : e.message || String(e)})).finally(() => { running = null; });
  return running;
}
// one of the other locked files, as text (which sheet the tracker is: tracker.js); null if there isn't one, or no code
export const haveCode = () => read().code || "";
export async function openLocked(name) {
  const code = haveCode();
  if (!code) return null;
  const index = await getIndex();
  return index[name] ? new TextDecoder().decode(await getFile(await keyFor(index, code), index[name])) : null;
}
// taken away on this device (and not fetched again until asked)
export async function dropFiles() { keep(Object.assign(read(), {off: true, done: []})); await dropPictures(); say({state: "idle"}); }

// on opening, back online, and when the code arrives from another device
export async function startFiles() {
  // (the phone cleared the pictures to make room: fetched again)
  if (picCount() && !(await picsStillHere())) { await dropPictures(); keep(Object.assign(read(), {done: []})); }
  const look = () => {
    const code = db.settings.filesCode, kept = read();
    if (code && code !== kept.code) { keep({code, start: true}); carryOn(); }
  };
  subscribe(look);
  look();
  carryOn();
  addEventListener("online", () => { if (now.state === "trouble") carryOn(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && now.state === "trouble") carryOn(); });
}
