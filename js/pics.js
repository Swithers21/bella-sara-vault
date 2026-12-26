// The card pictures: brought in once on each device from your own picture file ("Bella Sara card pictures.bsvpics"), kept
// on this device and never put on the website. The offline helper (sw.js) hands them to the page as pics/<card>.webp.
//   the file: "BSVPICS1", the length of its index (4 bytes), the index {v, pics: [[card, start, length, similar?]]}, the pictures
import {nudge} from "./store.js";
import {setCardPics} from "./ui.js";

const CACHE = "bsv-pics", KEY = "bsv.pics", MAGIC = "BSVPICS1";
let have = new Set(), similar = new Set();
const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || "null"); have = new Set(o ? o.ids : []); similar = new Set(o ? o.sim : []); } catch (e) { /* (storage off) */ } };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ids: [...have], sim: [...similar]})); } catch (e) { /* (storage off) */ } };
export const picCount = () => have.size;
export const hasPic = id => have.has(id);
export const picUrl = id => "pics/" + id + ".webp";
export function startPics() {
  read();
  setCardPics(id => have.has(id) ? [picUrl(id), similar.has(id)] : null);
}
export async function isPictureFile(file) { try { return new TextDecoder().decode(await file.slice(0, 8).arrayBuffer()) === MAGIC; } catch (e) { return false; } }
// brings the pictures in; onStep(done, of) as it goes. Returns how many
export async function takePictures(file, onStep) {
  if (!("caches" in window)) throw new Error("This browser can't keep pictures (private browsing can do this).");
  const size = new DataView(await file.slice(8, 12).arrayBuffer()).getUint32(0, true);
  const index = JSON.parse(await file.slice(12, 12 + size).text()), from = 12 + size, last = index.pics[index.pics.length - 1];
  if (last && from + last[1] + last[2] > file.size) throw new Error("That file isn't all there. Download it again.");
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const c = await caches.open(CACHE);
  let done = 0;
  for (let i = 0; i < index.pics.length; i += 24) {
    await Promise.all(index.pics.slice(i, i + 24).map(async ([id, at, n, sim]) => {
      const body = await file.slice(from + at, from + at + n).arrayBuffer();
      await c.put(new URL(picUrl(id), document.baseURI).href, new Response(body, {headers: {"Content-Type": "image/webp", "Content-Length": String(n)}}));
      have.add(id);
      if (sim) similar.add(id); else similar.delete(id);
      done++;
    }));
    if (onStep) onStep(done, index.pics.length);
  }
  keep();
  nudge();
  return done;
}
export async function dropPictures() { have = new Set(); similar = new Set(); keep(); try { await caches.delete(CACHE); } catch (e) { /* (none) */ } nudge(); }
// are they still on this device? (a phone short of room can clear them)
export async function picsStillHere() { try { const id = [...have][0], c = await caches.open(CACHE); return !!(await c.match(new URL(picUrl(id), document.baseURI).href)); } catch (e) { return true; } }
// one picture itself (for a wallpaper)
export async function picBlob(id) { const c = await caches.open(CACHE), r = await c.match(new URL(picUrl(id), document.baseURI).href); return r ? r.blob() : null; }
