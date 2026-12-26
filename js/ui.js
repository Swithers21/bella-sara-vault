// Pieces every screen uses: the html`` template tag, icons, money and dates, card pictures and foils.
import {h, render, Fragment} from "../vendor/preact.js";
import {useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect} from "../vendor/hooks.js";
import htm from "../vendor/htm.js";
import {faceOf} from "./looks.js";

export const html = htm.bind(h);
export {h, render, Fragment, useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect};

// ---------- money and numbers ----------
const usd0 = new Intl.NumberFormat("en-US", {style: "currency", currency: "USD", maximumFractionDigits: 0});
const usd2 = new Intl.NumberFormat("en-US", {style: "currency", currency: "USD"});
export const money = v => v == null || !isFinite(v) ? "–" : usd2.format(v);
// (big totals without cents, once they're big)
export const moneyBig = v => v == null || !isFinite(v) ? "–" : Math.abs(v) >= 1000 ? usd0.format(v) : usd2.format(v);
export const signed = v => v == null || !isFinite(v) ? "" : (v > 0 ? "+" : v < 0 ? "−" : "") + usd2.format(Math.abs(v));
export const plural = (n, one, many) => n + " " + (n === 1 ? one : (many || one + "s"));
export const round2 = v => Math.round(v * 100) / 100;
export const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export const fmtDate = iso => { const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso); return isNaN(d) ? "" : d.toLocaleDateString("en-US", {month: "short", day: "numeric", year: "numeric"}); };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- cards ----------
export const cleanName = name => String(name || "").trim();
// which foil a card's type gets: rainbow (shinies), silver (lenticulars), gold (promos), none
export function foilOf(type) {
  const t = String(type || "");
  return /shiny/i.test(t) ? "rainbow" : t === "Lenticular" ? "silver" : t === "Promo" ? "gold" : "";
}
export const shortRarity = r => ({"Promo Shiny": "Shiny promo", "Bonus Horse": "Bonus", "Bonus Treasure": "Bonus"})[r] || r || "";
// a card's number in its set: "12/55"; and what it is, in a word or two
export const codeIn = p => String((p && p.number) || "");
export const labelOf = p => !p ? "" : shortRarity(p.rarity);
export const tileSub = p => [p.number, labelOf(p)].filter(Boolean).join(" · ");
// the pictures to try for a card, in order: [[address, similar?, yours?]]. Your own photo of it, if you added one
// (photos.js); then the one from your picture file (pics.js). None: a drawn card in its set's colors
let ownPhoto = () => null, cardPic = () => null;
export const setOwnPhotos = f => { ownPhoto = f; };
export const setCardPics = f => { cardPic = f; };
export function photosOf(p) {
  if (!p) return [];
  const out = [], mine = ownPhoto(p.id), pic = cardPic(p.id);
  if (mine) out.push([mine, false, true]);
  if (pic) out.push([pic[0], pic[1], false]);
  return out;
}

// A card in its sleeve, with its foil. p: a card or product from data.js
export function Sleeve({p, size, qty, eager}) {
  // (which picture it's on, kept with the card it's for: another card, or a new first picture, starts again)
  const [at, setAt] = useState({id: null, n: 0});
  const foil = p ? foilOf(p.rarity) : "", list = photosOf(p), first = list.length ? list[0][0] : "";
  const n = p && at.id === p.id && at.first === first ? at.n : 0, cur = list[n], src = cur ? cur[0] : null, sealed = p && p.kind === "sealed";
  return html`<div class=${"sleeve" + (sealed ? " sealed" : foil ? " foil foil-" + foil : "")}>
    ${src ? html`<img key=${src} src=${src} alt="" loading=${eager ? "eager" : "lazy"} decoding="async" width="200" height="307" onError=${() => setAt({id: p.id, first, n: n + 1})}/>` : p ? html`<${Face} p=${p}/>` : null}
    ${src && cur[1] && size === "big" ? html`<span class="similar-tag">The regular card's picture</span>` : null}
    ${src && cur[2] && size === "big" ? html`<span class="similar-tag">Your photo</span>` : null}
    ${qty > 1 ? html`<span class="qty-badge">×${qty}</span>` : null}
  </div>`;
}
// a drawn card, for one with no picture here yet: its set's colors and motif, its name and number; or a product, with
// what kind of thing it is
export function Face({p}) {
  const f = faceOf(p.theme);
  if (p.kind === "sealed") return html`<span class=${"face face-" + p.group} style=${f.style}><span class="face-kind"><${Icon} name=${"g-" + p.group}/></span><b>${p.setNo ? p.setName : p.short}</b><small>${p.setNo ? p.cover || p.short : ""}</small></span>`;
  return html`<span class="face" style=${f.style}><span class="face-win"></span><b>${p.name}</b><small>${p.number || shortRarity(p.rarity)}</small></span>`;
}

// ---------- icons (24px, drawn with lines) ----------
const ICONS = {
  cards: "M7 3.5h8.5a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM18.5 6.5l1.2.4a1.5 1.5 0 0 1 .9 1.9l-3.6 10.6",
  sets: "M4 4.5h7v7H4zM13 4.5h7v7h-7zM4 13.5h7v7H4zM13 13.5h7v7h-7z",
  hunt: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20.5 20.5l-4.6-4.6M11 8v6M8 11h6",
  shop: "M4 8.5h16l-1.3 11a1.5 1.5 0 0 1-1.5 1.3H6.8a1.5 1.5 0 0 1-1.5-1.3zM8.5 8.5V7a3.5 3.5 0 0 1 7 0v1.5",
  market: "M4 9.5l1.6-5h12.8l1.6 5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8M10 20v-4.5h4V20",
  value: "M4 20h16M6.5 16.5l4-5 3.5 3 4.5-7M15 7.5h3.5V11",
  star: "M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  image: "M4.5 5h15v14h-15zM4.5 16l4.5-4.5 3.5 3.5 2.5-2.5 4.5 4.5M15 9.5h.01",
  box: "M3.5 8.5L12 4.5l8.5 4M3.5 8.5v9l8.5 4 8.5-4v-9M3.5 8.5l8.5 4 8.5-4M12 12.5v9",
  "g-pack": "M7 3.5h10v17H7zM7 6h10M7 18h10M12 9.2l.9 1.9 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z",
  "g-blister": "M6 3.5h12v17H6zM10.5 5.7h3M8.5 9h7v9h-7z",
  "g-box": "M3.5 8.5L12 4.5l8.5 4v9l-8.5 4-8.5-4zM3.5 8.5l8.5 4 8.5-4M12 12.5v9",
  "g-case": "M3.5 9.5h17v10h-17zM3.5 13.5h17M8.5 9.5v-5h7v5M10.5 16.5h3",
  "g-value": "M4 9h16v11H4zM12 9v11M4 13h16M12 9C9 9 7 7.8 7.5 6S11 5 12 9c1-4 4-4.8 4.5-3S15 9 12 9z",
  "g-gift": "M4 9h16v11H4zM12 9v11M4 13h16M12 9C9 9 7 7.8 7.5 6S11 5 12 9c1-4 4-4.8 4.5-3S15 9 12 9z",
  "g-tin": "M4.5 8c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3v9c0 1.7-3.4 3-7.5 3s-7.5-1.3-7.5-3zM4.5 8c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3",
  "g-lot": "M8 7.5h9v13H8zM5.5 17V5H15",
  "g-binder": "M6 3.5h12v17H6zM9 3.5v17M12 8h3.5M12 11h3.5",
  "g-book": "M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13",
  "g-toy": "M5 20v-6c0-5 3-8.5 7-9l1.5-1.5L15 6c2.5 1 4 3.5 4 6l-3 .5-2-1.5c0 3 1.5 4 1.5 9",
  "g-game": "M5 5h14v14H5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01",
  "g-other": "M8.5 4L4 7l2 4 2-1v10h8V10l2 1 2-4-4.5-3c-1 1.8-6 1.8-7 0z",
  plus: "M12 5v14M5 12h14",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.8-4.8",
  back: "M15 5l-7 7 7 7",
  chevron: "M9 5l7 7-7 7",
  palette: "M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-1 .8-1.7 1.8-1.7h2.2a3.7 3.7 0 0 0 3.7-3.7C20.5 6.9 16.7 3.5 12 3.5zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01",
  down: "M12 5v14M6.5 13.5L12 19l5.5-5.5",
  up: "M12 19V5M6.5 10.5L12 5l5.5 5.5",
  close: "M6 6l12 12M18 6L6 18",
  gear: "M10.36 4.89L10.65 2.39A9.7 9.7 0 0 1 13.35 2.39L13.64 4.89A7.3 7.3 0 0 1 15.87 5.81L17.84 4.25A9.7 9.7 0 0 1 19.75 6.16L18.19 8.13A7.3 7.3 0 0 1 19.11 10.36L21.61 10.65A9.7 9.7 0 0 1 21.61 13.35L19.11 13.64A7.3 7.3 0 0 1 18.19 15.87L19.75 17.84A9.7 9.7 0 0 1 17.84 19.75L15.87 18.19A7.3 7.3 0 0 1 13.64 19.11L13.35 21.61A9.7 9.7 0 0 1 10.65 21.61L10.36 19.11A7.3 7.3 0 0 1 8.13 18.19L6.16 19.75A9.7 9.7 0 0 1 4.25 17.84L5.81 15.87A7.3 7.3 0 0 1 4.89 13.64L2.39 13.35A9.7 9.7 0 0 1 2.39 10.65L4.89 10.36A7.3 7.3 0 0 1 5.81 8.13L4.25 6.16A9.7 9.7 0 0 1 6.16 4.25L8.13 5.81A7.3 7.3 0 0 1 10.36 4.89ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0Z",
  link: "M10 14l4-4M8.5 11.5L6 14a3 3 0 0 0 4 4l2.5-2.5M15.5 12.5L18 10a3 3 0 0 0-4-4l-2.5 2.5",
  trash: "M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13",
  binder: "M6 3.5h12v17H6zM6 8h12M6 12.5h12M6 17h12M10 3.5v17M14 3.5v17",
  print: "M7 8V3.5h10V8M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-6A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5v6a1.5 1.5 0 0 1-1.5 1.5H17M7 13.5h10v7H7z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  chart: "M4 20h16M6.5 16.5l4-5 3.5 3 4.5-7M15 7.5h3.5V11",
  filter: "M4 5.5h16l-6.2 7.4v5.4l-3.6 1.9v-7.3z",
  sort: "M8 4.5v15M4.5 16L8 19.5l3.5-3.5M16 19.5v-15M12.5 8L16 4.5l3.5 3.5",
  move: "M4 12h13M13 7.5l4.5 4.5-4.5 4.5M20.5 5v14",
  camera: "M4 8.5a1.5 1.5 0 0 1 1.5-1.5h2.3l1.5-2.5h5.4l1.5 2.5h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"
};
export const Icon = ({name, label}) => html`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
  aria-hidden=${label ? null : "true"} role=${label ? "img" : null} aria-label=${label || null}><path d=${ICONS[name]}/></svg>`;

// a small line chart of values over time (the collection, a card's price)
export function Spark({points, cls, label}) {
  const vals = points.filter(v => v != null);
  if (vals.length < 2) return null;
  const min = Math.min(...vals), max = Math.max(...vals), w = 120, hh = 52, n = points.length - 1;
  const y = v => max === min ? hh / 2 : 4 + (hh - 8) * (1 - (v - min) / (max - min));
  const d = points.map((v, i) => v == null ? null : (i ? "L" : "M") + (i * w / n).toFixed(1) + " " + y(v).toFixed(1)).filter(Boolean).join(" ").replace(/^L/, "M");
  return html`<svg class=${cls || "spark"} viewBox=${"0 0 " + w + " " + hh} preserveAspectRatio="none" role="img" aria-label=${label}>
    <path d=${d} fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}

// ---------- a passing message ----------
let toastSet = null;
export function Toasts() {
  const [t, setT] = useState(null);
  toastSet = setT;
  useEffect(() => { if (!t) return; const k = setTimeout(() => setT(null), t.undo ? 6000 : 3200); return () => clearTimeout(k); }, [t]);
  if (!t) return null;
  return html`<div class="toast" role="status">${t.text}${t.undo ? html`<button type="button" onClick=${() => { t.undo(); setT(null); }}>Undo</button>` : null}</div>`;
}
export const toast = (text, undo) => toastSet && toastSet({text, undo, k: Math.random()});

// the number of card columns that fit a width
export const colsFor = (w, min) => Math.max(2, Math.floor((w + 12) / ((min || 100) + 12)));
export function useWidth(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setW(Math.round(ref.current.getBoundingClientRect().width));
    const ro = new ResizeObserver(e => setW(Math.round(e[0].contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return w;
}

// A grid of many cards that only draws the rows on screen (a big collection stays quick on a phone).
// items: what to show; renderItem(item): one tile; min: the narrowest a tile may be
export function CardGrid({items, renderItem, min, keyOf}) {
  const ref = useRef(null);
  const w = useWidth(ref);
  const cols = w ? colsFor(w, min) : 3;
  const [rowH, setRowH] = useState(0);
  const gap = useRef(0);
  const [win, setWin] = useState([0, 12]);
  const rows = Math.ceil(items.length / cols);
  const big = items.length > 90;
  // (how tall a row is: measured from the first one)
  useLayoutEffect(() => {
    if (!ref.current || !w) return;
    const first = ref.current.querySelector(".tile, .pocket");
    if (first) { gap.current = parseFloat(getComputedStyle(ref.current).rowGap || 0) || 0; const h = first.getBoundingClientRect().height + gap.current; if (h && Math.abs(h - rowH) > 1) setRowH(h); }
  }, [w, cols, items.length ? keyOf(items[0]) : ""]);
  useEffect(() => {
    if (!big || !rowH) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      if (!ref.current) return;
      // (the rows on screen, and 3 either side; a grid wholly above or below the screen (one of several, under
      // headings) draws none, its height kept by the padding)
      const top = ref.current.getBoundingClientRect().top, vh = window.innerHeight;
      const a = Math.min(rows, Math.max(0, Math.floor(-top / rowH) - 3)), b = Math.max(a, Math.min(rows, Math.ceil((vh - top) / rowH) + 3));
      setWin(old => old[0] === a && old[1] === b ? old : [a, b]);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    // (the screen scrolls inside the app's frame, not the page: its scrolling caught on the way down)
    addEventListener("scroll", on, {passive: true, capture: true});
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on, {capture: true}); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [big, rowH, rows, cols]);
  const [a, b] = big && rowH ? win : [0, rows];
  // (nothing drawn till the grid's width is known: each card's picture is sized to its tile)
  const shown = w ? items.slice(a * cols, b * cols) : [];
  // (no rows drawn: as tall as when they are, one gap fewer than rows)
  let above = a * rowH, below = (rows - b) * rowH;
  if (a === b) { const all = Math.max(0, rows * rowH - gap.current); above = Math.min(above, all); below = all - above; }
  return html`<div ref=${ref} class="cards" style=${"--cols:" + cols + (big && rowH ? ";padding-top:" + above + "px;padding-bottom:" + below + "px" : "")}>
    ${shown.map(it => html`<${Fragment} key=${keyOf(it)}>${renderItem(it)}</${Fragment}>`)}
  </div>`;
}
