// The shop: every set's cards and everything else Bella Sara sold, on eBay and Amazon. Pick a set for its packs, boxes,
// tins, lots and every card still missing; search for anything; or browse books, tins, toys and games. With eBay connected
// (tools/update_ebay.py), what's for sale right now shows here too. A listing worth remembering can be saved to the hunt.
import {html, useState, useEffect, useMemo, Icon, Sleeve, money, moneyBig, plural, cleanName, tileSub, toast, uid, round2} from "../ui.js";
import {useDb, put} from "../store.js";
import {useDataInfo, setsNow, setNow, productsOfSet, cardsOfSet, search, priceOf, GROUPS, liveAt, liveFor, liveSearch, productNow} from "../data.js";
import {SORTS, TYPES, opts, setOpt, ebayUrl, amazonUrl, queryFor, setQueries, readLink} from "../shops.js";
import {faceOf} from "../looks.js";
import {back} from "../nav.js";
import {ownedPids} from "./sets.js";

// the pair of buttons: eBay (as you like its results ordered) and Amazon
export function ShopButtons({ebay, amazon, small}) {
  useDb();
  const cls = "btn shop-btn" + (small ? " btn-s" : "");
  return html`<div class=${"shop-btns" + (small ? " shop-btns-s" : "")}>
    <a class=${cls + " btn-ink"} href=${ebayUrl(ebay)} target="_blank" rel="noopener">eBay<${Icon} name="link"/></a>
    ${amazon ? html`<a class=${cls} href=${amazonUrl(amazon)} target="_blank" rel="noopener">Amazon<${Icon} name="link"/></a>` : null}</div>`;
}
// how eBay's results come: their order, and buy it now or auctions
function ShopOptions() {
  useDb();
  const o = opts();
  return html`<div class="shop-opts">
    <label><span>Sort</span><select class="input input-s" value=${o.sort} aria-label="Sort results by" onChange=${e => setOpt("sort", e.target.value)}>${SORTS.map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select></label>
    <label><span>On eBay, show</span><select class="input input-s" value=${o.type} aria-label="Kinds of eBay listing" onChange=${e => setOpt("type", e.target.value)}>${TYPES.map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select></label></div>`;
}

export function ShopScreen() {
  useDataInfo();
  const store = useDb();
  const [text, setText] = useState("");
  const [res, setRes] = useState([]);
  const [open, setOpen] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { const t = text.trim(); if (!t) { setRes([]); return; } let live = true; const k = setTimeout(() => search(t, {limit: 12}).then(r => live && setRes(r.items)), 80); return () => { live = false; clearTimeout(k); }; }, [text]);
  const t = text.trim(), onNow = liveSearch(t), more = productsOfSet(0), owned = useMemo(() => ownedPids(store.items), [store.items]);
  return html`<header class="top"><h1>Shop</h1><button class="icon-btn" type="button" aria-label="Save a listing you found" onClick=${() => setSaving(true)}><${Icon} name="plus"/></button></header>
    <form class="search" style="margin:4px 0 12px" onSubmit=${e => { e.preventDefault(); if (t) window.open(ebayUrl("bella sara " + t), "_blank", "noopener"); }}><${Icon} name="search"/>
      <input class="input" type="search" enterkeyhint="search" placeholder="Search eBay and Amazon for anything" value=${text} onInput=${e => setText(e.target.value)} aria-label="Search the shops"/></form>
    ${t ? html`<div class="shop-any"><b>“Bella Sara ${t}”</b><${ShopButtons} ebay=${"bella sara " + t} amazon=${"bella sara " + t} small/></div>
      ${onNow.length ? html`<section class="section-h"><h2>On eBay now</h2><span class="hint">${plural(onNow.length, "listing")}</span></section><${LiveList} key=${t} items=${onNow}/>` : null}
      <div class="rows" style="margin-bottom:18px">${res.map(p => html`<${ShopRow} key=${p.id} p=${p} have=${owned.has(p.id)}/>`)}</div>` : null}
    <${ShopOptions}/>
    <section class="section-h"><h2>By set</h2>${liveAt() ? html`<span class="hint">eBay checked ${new Date(liveAt()).toLocaleString("en-US", {month: "short", day: "numeric", hour: "numeric"})}</span>` : null}</section>
    <div class="shop-sets">${setsNow().map(s => { const all = cardsOfSet(s.no), need = all.filter(p => !owned.has(p.id)).length, live = liveFor(s.no).length; return html`<a class="shop-set" key=${s.no} href=${"#/shop/" + s.no} style=${faceOf(s.theme).style}>
      <span class="shop-set-art"></span><b>${s.name}</b><small>${live ? plural(live, "listing") + " now" : need ? need + " to find" : "Complete"}</small></a>`; })}</div>
    <section class="section-h"><h2>Everything else</h2></section>
    ${GROUPS.map(([g, title]) => { const items = more.filter(p => p.group === g); if (!items.length) return null; return html`<details class="hunt-group" key=${g} open=${!!open[g]} onToggle=${e => setOpen(Object.assign({}, open, {[g]: e.currentTarget.open}))}>
      <summary><span class="hunt-group-title">${title}</span><span class="hint">${items.length}</span><${Icon} name="chevron"/></summary>
      ${open[g] ? html`<div class="rows">${items.map(p => html`<${ShopRow} key=${p.id} p=${p} have=${owned.has(p.id)}/>`)}</div>` : null}</details>`; })}
    ${saving ? html`<${SaveListing} onClose=${() => setSaving(false)}/>` : null}`;
}

// one thing to buy: its picture, what it is, what it's worth, and its two buttons
export function ShopRow({p, have, wanted}) {
  const q = queryFor(p), pr = priceOf(p), sub = p.kind === "sealed" ? p.note : tileSub(p);
  return html`<div class="row shop-row">
    <a href=${"#/card/" + p.id} class="shop-pic" aria-label=${cleanName(p.name)}><${Sleeve} p=${p}/></a>
    <span class="shop-what"><a href=${"#/card/" + p.id}><div class="row-title">${p.kind === "sealed" && p.setNo ? p.short : cleanName(p.name)}</div>${sub ? html`<div class="row-sub">${sub}</div>` : null}
      <div class="row-sub">${[have ? "Have it" : "", pr ? "worth about " + money(pr.m) : ""].filter(Boolean).join(" · ")}</div></a></span>
    <${ShopButtons} ebay=${q.ebay} amazon=${q.amazon} small/></div>`;
}

// a set's own shop
export function SetShopScreen({no}) {
  useDataInfo();
  const store = useDb();
  const s = setNow(no), owned = useMemo(() => ownedPids(store.items), [store.items]);
  const [show, setShow] = useState("need");
  const [limit, setLimit] = useState(40);
  const head = html`<header class="top"><button class="icon-btn back" type="button" onClick=${() => back("shop")} aria-label="Back"><${Icon} name="back"/></button><h1 class=${s && s.name.length > 17 ? "long" : ""}>${s ? s.name : "Shop"}</h1>
    ${s ? html`<a class="icon-btn" href=${"#/set/s" + no} aria-label=${"The " + s.name + " set"}><${Icon} name="binder"/></a>` : null}</header>`;
  if (!s) return head;
  const q = setQueries(s), things = productsOfSet(no), packs = things.filter(p => p.group === "pack"), rest = things.filter(p => p.group !== "pack"), live = liveFor(no);
  const cards = cardsOfSet(no), need = cards.filter(p => !owned.has(p.id));
  const shown = (show === "need" ? need : show === "shiny" ? need.filter(p => p.part === "shiny") : cards).slice().sort((a, b) => (priceOf(a)?.m ?? 1e9) - (priceOf(b)?.m ?? 1e9) || a.id - b.id);
  return html`${head}
    <${ShopOptions}/>
    <div class="shop-quick">${[q.all, q.pick, q.lots, q.full].map(x => html`<div class="quick" key=${x.t}><b>${x.t}</b>${x.sub ? html`<small>${x.sub}</small>` : null}<${ShopButtons} ebay=${x.ebay} amazon=${x.amazon} small/></div>`)}</div>
    ${live.length ? html`<section class="section-h"><h2>On eBay now</h2><span class="hint">${plural(live.length, "listing")}</span></section><${LiveList} items=${live}/>` : null}
    ${packs.length ? html`<section class="section-h"><h2>Booster packs</h2><span class="hint">${plural(packs.length, "cover")}</span></section>
      <div class="covers">${packs.map(p => html`<a key=${p.id} class="cover-tile" href=${"#/card/" + p.id}><${Sleeve} p=${p}/><small>${p.cover.replace(/ cover$/, "")}${owned.has(p.id) ? " ✓" : ""}</small></a>`)}</div>
      <${ShopButtons} ebay=${queryFor(packs[0]).ebay} amazon=${queryFor(packs[0]).amazon}/>` : null}
    ${rest.length ? html`<section class="section-h"><h2>Boxes, tins and more</h2></section><div class="rows">${rest.map(p => html`<${ShopRow} key=${p.id} p=${p} have=${owned.has(p.id)}/>`)}</div>` : null}
    <section class="section-h"><h2>Card by card</h2><span class="hint">${need.length ? plural(need.length, "card") + " to find, about " + moneyBig(need.reduce((t, p) => t + (priceOf(p)?.m || 0), 0)) : "You have them all"}</span></section>
    <div class="seg" role="group" aria-label="Show" style="margin:0 0 12px">${[["need", "Still need"], ["shiny", "Shinies I need"], ["all", "Every card"]].map(([k, l]) => html`<button type="button" class="chip" key=${k} aria-pressed=${show === k} onClick=${() => { setShow(k); setLimit(40); }}>${l}</button>`)}</div>
    <div class="rows">${shown.slice(0, limit).map(p => html`<${ShopRow} key=${p.id} p=${p} have=${owned.has(p.id)}/>`)}</div>
    ${shown.length > limit ? html`<div class="btn-row"><button class="btn" type="button" onClick=${() => setLimit(limit + 80)}>Show ${Math.min(80, shown.length - limit)} more</button></div>` : null}
    ${!shown.length ? html`<p class="hint">${show === "all" ? "No cards." : "Nothing left to find here."}</p>` : null}`;
}

// what's for sale right now, from eBay
export function LiveList({items}) {
  const [all, setAll] = useState(false);
  const store = useDb(), saved = new Set(store.finds.map(f => f.url));
  const list = items.slice().sort((a, b) => (a.p + (a.s || 0)) - (b.p + (b.s || 0)));
  const watch = x => toast("Saved to the hunt", put("finds", {id: uid(), url: x.u, shop: "eBay", title: x.t, price: round2(x.p + (x.s || 0)), pid: (x.m || [])[0] || null, state: "watching", added: new Date().toISOString()}));
  return html`<div class="rows live">${(all ? list : list.slice(0, 8)).map(x => html`<div class="row live-row" key=${x.id}>
      <a class="live-pic" href=${x.u} target="_blank" rel="noopener">${x.i ? html`<img src=${x.i} alt="" loading="lazy" decoding="async"/>` : html`<${Icon} name="image"/>`}</a>
      <a class="live-what" href=${x.u} target="_blank" rel="noopener"><div class="row-title">${x.t}</div><div class="row-sub">${[x.c, x.a ? (x.n ? plural(x.n, "bid") : "No bids yet") + (x.e ? ", ends " + new Date(x.e).toLocaleString("en-US", {weekday: "short", hour: "numeric"}) : "") : "Buy It Now"].filter(Boolean).join(" · ")}</div></a>
      <span class="row-end"><div class="num">${money(x.p)}</div><div class="hint">${x.s ? "+ " + money(x.s) + " shipping" : x.s === 0 ? "free shipping" : ""}</div>
        <button class="link" type="button" disabled=${saved.has(x.u)} onClick=${() => watch(x)}>${saved.has(x.u) ? "Saved" : "Save"}</button></span></div>`)}</div>
    ${list.length > 8 ? html`<div class="btn-row"><button class="btn btn-quiet" type="button" onClick=${() => setAll(!all)}>${all ? "Show fewer" : "Show all " + list.length}</button></div>` : null}`;
}

// ---------- a listing you found: paste its link, what it's for and its price; it waits on the hunt ----------
export function SaveListing({onClose, pid}) {
  const [link, setLink] = useState(""), [title, setTitle] = useState(""), [price, setPrice] = useState(""), [find, setFind] = useState(""), [res, setRes] = useState([]), [pick, setPick] = useState(pid ? productNow(pid) : null);
  const got = readLink(link);
  useEffect(() => { const t = find.trim(); if (!t) { setRes([]); return; } let live = true; const k = setTimeout(() => search(t, {limit: 6}).then(r => live && setRes(r.items)), 100); return () => { live = false; clearTimeout(k); }; }, [find]);
  const save = () => {
    toast("Saved to the hunt", put("finds", {id: uid(), url: got.url, shop: got.shop, title: title.trim() || (pick ? cleanName(pick.name) + ", " + pick.setName : got.shop + " listing"), price: price === "" ? null : round2(+price), pid: pick ? pick.id : null, state: "watching", added: new Date().toISOString()}));
    onClose();
  };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="saveTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="saveTitle">Save a listing</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <p class="hint" style="margin-top:0">Found something on eBay or Amazon? Copy its link there (Share, then Copy link) and paste it here to keep an eye on it.</p>
      <label class="field"><span>Link</span><input class="input" type="url" value=${link} placeholder="Paste the link" autofocus onInput=${e => setLink(e.target.value)}/></label>
      ${link.trim() && !got ? html`<p class="hint" role="alert">That doesn't look like a link yet.</p>` : got ? html`<p class="hint" role="status">A link to ${got.shop}.</p>` : null}
      <label class="field"><span>Price with shipping (optional)</span><input class="input" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$" value=${price} onInput=${e => setPrice(e.target.value)}/></label>
      ${pick ? html`<div class="field"><span>It's for</span><div class="rows"><div class="row"><span style="width:40px"><${Sleeve} p=${pick}/></span><span><div class="row-title">${cleanName(pick.name)}</div><div class="row-sub">${[tileSub(pick), pick.setName].filter(Boolean).join(" · ")}</div></span><button class="link" type="button" onClick=${() => setPick(null)}>Change</button></div></div></div>`
      : html`<label class="field"><span>What is it? (optional)</span><input class="input" type="search" value=${find} placeholder="Find the card or product" onInput=${e => { setFind(e.target.value); setTitle(e.target.value); }}/></label>
        ${res.length ? html`<div class="rows" style="margin-bottom:14px">${res.map(p => html`<button type="button" class="row" key=${p.id} onClick=${() => { setPick(p); setFind(""); setTitle(""); }}><span style="width:36px"><${Sleeve} p=${p}/></span><span><div class="row-title">${cleanName(p.name)}</div><div class="row-sub">${[tileSub(p), p.setNo ? p.setName : ""].filter(Boolean).join(" · ")}</div></span></button>`)}</div>` : null}`}
      <button class="btn btn-ink btn-block" type="button" disabled=${!got} onClick=${save}>Save it</button>
    </div>`;
}
