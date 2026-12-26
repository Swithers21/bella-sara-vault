// Value: what the collection is worth over time (value.js); set by set, what you have and what's left to buy; and your
// most valuable cards, with what you paid against what they're worth.
import {html, useMemo, Sleeve, money, moneyBig, signed, plural, cleanName, tileSub} from "../ui.js";
import {useDb} from "../store.js";
import {useDataInfo, setsNow, priceOf} from "../data.js";
import {faceOf} from "../looks.js";
import {ValueView} from "./value.js";
import {useOwned} from "./cards.js";
import {listFor, cardsFor, progressOf, ownedPids} from "./sets.js";

const VIEWS = [["time", "Over time"], ["sets", "By set"], ["top", "Best cards"]];
export function ValueScreen({view}) {
  const v = VIEWS.some(([k]) => k === view) ? view : "time";
  return html`<header class="top"><h1>Value</h1></header>
    <div class="seg" role="tablist" aria-label="Value" style="margin:0 0 18px">${VIEWS.map(([k, l]) => html`<a class="chip chip-link" key=${k} role="tab" aria-pressed=${v === k} aria-selected=${v === k} href=${"#/value/" + k}>${l}</a>`)}</div>
    ${v === "time" ? html`<${ValueView}/>` : v === "sets" ? html`<${BySet}/>` : html`<${Best}/>`}`;
}
// each set: what your cards in it are worth, against the whole set
function BySet() {
  const store = useDb(), info = useDataInfo();
  const owned = useMemo(() => ownedPids(store.items), [store.items]);
  const rows = useMemo(() => !info.ready ? [] : setsNow().map(s => { const pr = progressOf(cardsFor(listFor("s" + s.no, store.lists)), owned); return {s, pr, full: pr.worth + pr.toGo}; }), [info.ready, store.lists, owned, store.values]);
  const have = rows.reduce((t, r) => t + r.pr.worth, 0), full = rows.reduce((t, r) => t + r.full, 0), most = Math.max(1, ...rows.map(r => r.full));
  const unpriced = rows.some(r => r.s.no === 21);
  return html`<div class="facts value-facts"><div class="fact"><b>${moneyBig(have)}</b><span>one of each card you have</span></div><div class="fact"><b>${moneyBig(full - have)}</b><span>about what's left would cost</span></div><div class="fact"><b>${moneyBig(full)}</b><span>every set, complete</span></div></div>
    <div class="rows">${rows.map(({s, pr, full: f}) => html`<a class="row set-value" key=${s.no} href=${"#/set/s" + s.no} style=${faceOf(s.theme).style}>
      <span class="set-dot"></span><span><div class="row-title">${s.name}</div>
        <span class="set-bar" aria-hidden="true"><i style=${"width:" + Math.max(f ? 1.5 : 0, 100 * f / most) + "%"}><b style=${"width:" + (f ? 100 * pr.worth / f : 0) + "%"}></b></i></span>
        <div class="row-sub">${pr.have + " of " + pr.total}${f ? " · " + moneyBig(pr.toGo) + " to go" : " · no prices yet"}</div></span>
      <span class="row-end num">${f ? moneyBig(pr.worth) : "–"}</span></a>`)}</div>
    ${unpriced ? html`<p class="hint">The bar is the whole set's value, and its darker part is yours. Foals has no prices: only trial prints exist.</p>` : null}`;
}
function Best() {
  const owned = useOwned().filter(o => o.p && o.value != null).sort((a, b) => b.value - a.value);
  const paid = owned.filter(o => o.item.paid != null), cost = paid.reduce((t, o) => t + o.item.paid * o.item.qty, 0), now = paid.reduce((t, o) => t + o.total, 0);
  if (!owned.length) return html`<p class="hint">Add cards to see your best ones here.</p>`;
  return html`${paid.length ? html`<div class="facts value-facts"><div class="fact"><b>${moneyBig(cost)}</b><span>paid, for the ${plural(paid.reduce((t, o) => t + o.item.qty, 0), "card")} with a price</span></div><div class="fact"><b>${moneyBig(now)}</b><span>worth now</span></div>
      <div class="fact"><b class=${now >= cost ? "gain" : "loss"}>${signed(now - cost) || "$0.00"}</b><span>difference</span></div></div>` : null}
    <div class="rows">${owned.slice(0, 40).map((o, i) => html`<a class="row" key=${o.item.id} href=${"#/card/" + o.p.id + "?copy=" + o.item.id} style="grid-template-columns:2ch 44px minmax(0,1fr) auto">
      <span class="chase-n">${i + 1}</span><span><${Sleeve} p=${o.p}/></span><span><div class="row-title">${cleanName(o.p.name)}</div><div class="row-sub">${[tileSub(o.p), o.p.setName].join(" · ")}</div></span>
      <span class="row-end"><div class="num">${money(o.value)}</div><div class="hint">${(priceOf(o.p) || {}).src === "Estimate" ? "estimate" : o.item.paid != null ? "paid " + money(o.item.paid) : ""}</div></span></a>`)}</div>`;
}
