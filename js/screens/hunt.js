// The hunt: what you're after. Listings you've saved from eBay and Amazon; wants down to your price; is this a good price
// (at a show, online)?; your want list; and everything still missing from the sets you're working on, cheapest first,
// each with its eBay and Amazon search. Every set folds open and shut, and stays as you left it (on this device).
import {html, useState, useEffect, useMemo, Icon, Sleeve, money, moneyBig, plural, cleanName, tileSub, toast, round2, fmtDate} from "../ui.js";
import {useDb, put, remove} from "../store.js";
import {search, priceOf, priceFrom, productNow, useDataInfo, CONDITIONS, condFactor, bySet, setsNow} from "../data.js";
import {queryFor} from "../shops.js";
import {ShopButtons, SaveListing, ShopRow} from "./shop.js";
import {listFor, cardsFor, ownedPids} from "./sets.js";
import {AddSheet} from "./add.js";

const worth = items => items.reduce((t, x) => t + (priceOf(x.p)?.m || 0), 0);
// which groups are open: {"want:Treasures": 1, "miss:s9": 1}, kept on this device
const OPEN_KEY = "bsv.huntOpen";
function useOpen() {
  const [open, setOpen] = useState(() => { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || "{}") || {}; } catch (e) { return {}; } });
  const set = (keys, on) => setOpen(o => {
    const n = Object.assign({}, o);
    for (const k of [].concat(keys)) { if (on) n[k] = 1; else delete n[k]; }
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(n)); } catch (e) { /* (storage off: for this visit) */ }
    return n;
  });
  return [open, set];
}
function Group({k, title, sub, open, onToggle, children}) {
  return html`<details class="hunt-group" open=${!!open} onToggle=${e => { if (e.currentTarget.open !== !!open) onToggle(k, e.currentTarget.open); }}>
    <summary><span class="hunt-group-title">${title}</span><span class="hint">${sub}</span><${Icon} name="chevron"/></summary>
    ${open ? children : null}</details>`;
}

// ---------- your price: something wanted is worth no more than you'd pay (its value here, or a saved listing for it) ----------
export function useDeals() {
  const store = useDb();
  useDataInfo();
  return store.wants.filter(w => w.target != null).map(w => {
    const p = productNow(w.pid), pr = priceOf(p), found = store.finds.filter(f => f.pid === w.pid && f.state === "watching" && f.price != null).sort((a, b) => a.price - b.price)[0];
    const at = found && found.price <= w.target ? {price: found.price, find: found} : pr && pr.m <= w.target ? {price: pr.m} : null;
    return p && at ? Object.assign({w, p}, at) : null;
  }).filter(Boolean).sort((a, b) => (b.w.target - b.price) - (a.w.target - a.price));
}
function TargetSheet({w, p, onClose}) {
  const pr = priceOf(p);
  const [v, setV] = useState(w.target != null ? String(w.target) : "");
  const save = t => { toast(t == null ? "Your price taken off" : "Your price: " + money(t), put("wants", Object.assign({}, w, {target: t}))); onClose(); };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="targetTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="targetTitle">Your price</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <p class="hint" style="margin-top:0">${[cleanName(p.name), tileSub(p)].filter(Boolean).join(" · ")}. ${pr ? "Worth about " + money(pr.m) + "." : ""} When it's worth no more than your price, or a listing you've saved is, it's at the top of the hunt.</p>
      <label class="field"><span>You'd pay</span><input class="input" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$" value=${v} onInput=${e => setV(e.target.value)} style="max-width:12rem" autofocus/></label>
      <div class="btn-row"><button class="btn btn-ink" type="button" disabled=${!(+v > 0)} onClick=${() => save(round2(+v))}>Save</button>
        ${w.target != null ? html`<button class="btn btn-quiet" type="button" onClick=${() => save(null)}>No price</button>` : null}</div>
    </div>`;
}
// how an asking price compares: under 85% of its value is good, up to 110% fair, more is high; an estimate says so
export function verdict(ask, value, src) {
  if (!(ask > 0)) return null;
  if (value == null) return {k: "none", t: "There's no price here to compare with. Check what it's sold for on eBay."};
  const r = ask / value, pct = Math.round(Math.abs(1 - r) * 100), k = r <= .85 ? "good" : r <= 1.1 ? "fair" : "high";
  return {k, t: (k === "good" ? "Good price: " : k === "fair" ? "Fair: " : "High: ") + (pct === 0 ? "right at" : pct + "% " + (r < 1 ? "under" : "over")) + " its value here of " + money(value) + "." + (src === "Estimate" ? " That's only an estimate, so check eBay's sold prices too." : "")};
}

export function HuntScreen() {
  const store = useDb();
  const info = useDataInfo();
  const [checking, setChecking] = useState(null), [saving, setSaving] = useState(false), [bought, setBought] = useState(null);
  const [text, setText] = useState("");
  const [res, setRes] = useState([]);
  useEffect(() => { const t = text.trim(); if (!t) { setRes([]); return; } let live = true; const k = setTimeout(() => search(t, {limit: 24}).then(r => live && setRes(r.items)), 100); return () => { live = false; clearTimeout(k); }; }, [text]);
  const [open, setOpen] = useOpen();
  const deals = useDeals(), owned = useMemo(() => ownedPids(store.items), [store.items]);
  const wants = store.wants.map(w => ({w, p: productNow(w.pid)})).filter(x => x.p);
  const finds = store.finds.filter(f => f.state === "watching").sort((a, b) => String(b.added).localeCompare(String(a.added)));
  const missing = useMemo(() => !info.ready ? [] : setsNow().map(s => { const l = listFor("s" + s.no, store.lists), cards = cardsFor(l), need = cards.filter(p => !owned.has(p.id)); return {s, need, on: l.follow || (l.follow !== false && need.length < cards.length)}; })
    .filter(x => x.on && x.need.length), [info.ready, store.lists, owned]);
  const done = (f, state) => { toast(state === "bought" ? "Marked as bought" : "Taken off your saved listings", put("finds", Object.assign({}, f, {state}))); if (state === "bought" && f.pid) setBought(f); };
  return html`<header class="top"><h1>The hunt</h1><button class="icon-btn" type="button" aria-label="Save a listing you found" onClick=${() => setSaving(true)}><${Icon} name="plus"/></button></header>
    <section class="section-h" style="margin-top:4px"><h2>Is this a good price?</h2></section>
    <div class="search" style="margin:0 0 12px"><${Icon} name="search"/><input class="input" type="search" placeholder="Name, number or set" value=${text} onInput=${e => setText(e.target.value)} aria-label="Card to price-check"/></div>
    ${res.length ? html`<div class="rows" style="margin-bottom:8px">${res.map(p => html`<button type="button" class="row" key=${p.id} onClick=${() => setChecking(p)}>
      <span style="width:40px"><${Sleeve} p=${p}/></span><span><div class="row-title">${cleanName(p.name)}</div><div class="row-sub">${[tileSub(p), p.setNo ? p.setName : ""].filter(Boolean).join(" · ")}</div></span>
      <span class="row-end num">${money(priceOf(p)?.m)}</span></button>`)}</div>` : null}
    ${deals.length ? html`<section class="section-h hunt-head"><h2>At your price</h2><span class="hint">${plural(deals.length, "want")}</span></section>
      <div class="rows deals">${deals.map(({w, p, price, find}) => html`<div class="row shop-row" key=${w.id}><a href=${"#/card/" + p.id} class="shop-pic"><${Sleeve} p=${p}/></a>
        <a class="shop-what" href=${"#/card/" + p.id}><div class="row-title">${cleanName(p.name)}</div><div class="row-sub">${find ? "Saved listing at " : "Worth about "}<b class="gain">${money(price)}</b> · your price ${money(w.target)}</div></a>
        ${find ? html`<a class="btn btn-ink btn-s" href=${find.url} target="_blank" rel="noopener">Open</a>` : html`<${ShopButtons} ebay=${queryFor(p).ebay} amazon=${queryFor(p).amazon} small/>`}</div>`)}</div>` : null}
    <section class="section-h hunt-head"><h2>Saved listings</h2>${finds.length ? html`<span class="hint">${plural(finds.length, "listing")}</span>` : null}</section>
    ${finds.length ? html`<div class="rows">${finds.map(f => { const p = f.pid ? productNow(f.pid) : null, v = p && f.price != null ? verdict(f.price, priceOf(p)?.m, priceOf(p)?.src) : null; return html`<div class="row shop-row find-row" key=${f.id}>
        <span class="shop-pic">${p ? html`<${Sleeve} p=${p}/>` : html`<span class="code">${f.shop}</span>`}</span>
        <span class="shop-what"><div class="row-title">${f.title}</div><div class="row-sub">${[f.shop, f.price != null ? money(f.price) : "", v && v.k === "good" ? "good price" : v && v.k === "high" ? "high" : "", "saved " + fmtDate(f.added)].filter(Boolean).join(" · ")}</div></span>
        <span class="shop-btns shop-btns-s"><a class="btn btn-ink btn-s" href=${f.url} target="_blank" rel="noopener">Open</a><button class="btn btn-s" type="button" onClick=${() => done(f, "bought")}>Bought it</button>
          <button class="link" type="button" onClick=${() => done(f, "gone")}>Remove</button></span></div>`; })}</div>`
      : html`<p class="hint" style="margin-top:0">Found something on eBay or Amazon? <button class="link" type="button" onClick=${() => setSaving(true)}>Save its link here</button> to compare and come back to it.</p>`}
    <section class="section-h hunt-head"><h2>Your want list</h2>${wants.length ? html`<span class="hint">${plural(wants.length, "want")}, about ${moneyBig(worth(wants))}</span>` : null}</section>
    ${bySet(wants).map(g => html`<${Group} key=${g.name} k=${"want:" + g.name} open=${open["want:" + g.name] !== undefined ? open["want:" + g.name] : 0} onToggle=${setOpen} title=${g.name} sub=${plural(g.items.length, "want")}>
      <div class="rows">${g.items.map(x => html`<${WantRow} key=${x.w.id} w=${x.w} p=${x.p}/>`)}</div></${Group}>`)}
    ${!wants.length ? html`<p class="hint" style="margin-top:0">Add anything from its page with “Want it”.</p>` : null}
    <section class="section-h hunt-head"><h2>Missing from your sets</h2></section>
    ${missing.map(({s, need}) => { const k = "miss:s" + s.no; return html`<${Group} key=${k} k=${k} open=${open[k]} onToggle=${setOpen} title=${s.name} sub=${plural(need.length, "card") + " · about " + moneyBig(worth(need.map(p => ({p}))))}>
      <${Missing} need=${need}/><p class="hint" style="margin:10px 14px"><a href=${"#/shop/" + s.no}>Everything for sale for ${s.name}</a></p></${Group}>`; })}
    ${info.ready && !missing.length ? html`<p class="hint" style="margin-top:0">Check off a card in a set, or tap “Work on this set”, and what it still needs shows here.</p>` : null}
    ${checking ? html`<${PriceSheet} p=${checking} onClose=${() => setChecking(null)} onBuy=${paid => { setChecking(null); setBought({pid: checking.id, price: paid}); }}/>` : null}
    ${saving ? html`<${SaveListing} onClose=${() => setSaving(false)}/>` : null}
    ${bought && productNow(bought.pid) ? html`<${AddSheet} p=${productNow(bought.pid)} paid=${bought.price} onAdded=${() => { const w = store.wants.find(x => x.pid === bought.pid); if (w) remove("wants", w.id); }} onClose=${() => setBought(null)}/>` : null}`;
}
function Missing({need}) {
  const [n, setN] = useState(30);
  const list = need.slice().sort((a, b) => (priceOf(a)?.m ?? 1e9) - (priceOf(b)?.m ?? 1e9) || a.id - b.id);
  return html`<div class="rows">${list.slice(0, n).map(p => html`<${ShopRow} key=${p.id} p=${p}/>`)}</div>
    ${list.length > n ? html`<div class="btn-row" style="margin:12px 14px 0"><button class="btn btn-quiet" type="button" onClick=${() => setN(n + 60)}>Show ${Math.min(60, list.length - n)} more</button></div>` : null}`;
}
function WantRow({w, p}) {
  const [pricing, setPricing] = useState(false);
  const pr = priceOf(p), q = queryFor(p);
  return html`<div class="row shop-row">
    <a href=${"#/card/" + p.id} class="shop-pic"><${Sleeve} p=${p}/></a>
    <span class="shop-what"><a href=${"#/card/" + p.id}><div class="row-title">${cleanName(p.name)}</div><div class="row-sub">${[tileSub(p), pr ? money(pr.m) : ""].filter(Boolean).join(" · ")}</div></a>
      <button class="link want-price" type="button" onClick=${() => setPricing(true)}>${w.target != null ? "Your price " + money(w.target) : "Set your price"}</button>
      <button class="link want-price" type="button" onClick=${() => toast("Taken off your want list", remove("wants", w.id))}>Remove</button></span>
    <${ShopButtons} ebay=${q.ebay} amazon=${q.amazon} small/>
    ${pricing ? html`<${TargetSheet} w=${w} p=${p} onClose=${() => setPricing(false)}/>` : null}</div>`;
}
// someone's asking price against its value here, for its condition; bought it? straight in
function PriceSheet({p, onClose, onBuy}) {
  const [cond, setCond] = useState("NM"), [ask, setAsk] = useState("");
  const pr = priceOf(p), f = p.kind === "sealed" ? 1 : condFactor(cond), v = verdict(+ask, pr ? round2(pr.m * f) : null, pr && pr.src);
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="dealTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="dealTitle">${cleanName(p.name)}</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <div class="add-what"><${Sleeve} p=${p} eager/><div><div class="num">${tileSub(p)}</div><div class="hint">${p.setName}</div>
        <div class="add-price num">${money(pr ? pr.m * f : null)}</div><div class="hint">${priceFrom(p, pr)}</div></div></div>
      ${p.kind !== "sealed" ? html`<div class="field"><span>Condition</span><div class="seg">${CONDITIONS.map(([k, l]) => html`<button type="button" class="chip" aria-pressed=${cond === k} onClick=${() => setCond(k)}>${l}</button>`)}</div></div>` : null}
      <label class="field"><span>Their price, with shipping</span><input class="input" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$" value=${ask} onInput=${e => setAsk(e.target.value)} autofocus/></label>
      ${v ? html`<p class=${"verdict verdict-" + v.k} role="status">${v.t}</p>` : null}
      <button class="btn btn-ink btn-block" type="button" onClick=${() => onBuy(+ask > 0 ? round2(+ask) : null)}>I bought it${+ask > 0 ? " for " + money(+ask) : ""}</button>
    </div>`;
}
