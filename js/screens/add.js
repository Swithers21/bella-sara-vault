// Adding: find a card, sticker, promo or product by its name, number or set, then say what condition, how many and where
// it's kept. The search stays put, so a run of cards goes in quickly.
import {html, useState, useEffect, Icon, Sleeve, money, cleanName, tileSub, toast, round2, plural} from "../ui.js";
import {useDb, setSetting} from "../store.js";
import {addCopies, nextToBulk, bulkOn, inBulk, BULK} from "../bulk.js";
import {search, priceOf, CONDITIONS, useDataInfo, priceFrom} from "../data.js";
import {back} from "../nav.js";

// Where a copy is kept: a drop-down of every place written on your copies, A to Z, with "Add a new place" to write one in
// (one written the same as a place you have, in other capitals, is that place).
// What's being written is the copy's place already, so adding the card straight away keeps it; Cancel puts back the one before.
const NEW_PLACE = "\u0000new";
export const placesOf = items => [...new Set(items.map(x => String(x.place || "").trim()).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, "en", {sensitivity: "base", numeric: true}));
let pickerN = 0;
export function PlacePicker({value, onChange, label, placeholder}) {
  const store = useDb();
  const [added, setAdded] = useState([]);   // (places written in here, on no copy yet)
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [before, setBefore] = useState("");
  const [id] = useState(() => "place" + ++pickerN);
  const places = placesOf(store.items.concat(added.map(place => ({place}))));
  const known = placesOf(store.items.concat(added.concat(value || [], bulkOn() ? BULK : []).map(place => ({place}))));
  const tidy = t => { const v = t.trim().replace(/\s+/g, " "); return v ? places.find(x => x.toLowerCase() === v.toLowerCase()) || v : ""; };
  const write = t => { setDraft(t); onChange(tidy(t) || before); };
  const done = () => { const v = tidy(draft); if (v && !places.includes(v)) setAdded(added.concat(v)); onChange(v || before); setWriting(false); };
  const cancel = () => { onChange(before); setWriting(false); };
  return html`<div class="field"><span id=${id}>${label}</span>
    ${writing ? html`<div class="place-new">
        <input class="input" aria-labelledby=${id} aria-label="New place" placeholder=${placeholder} value=${draft} autofocus onInput=${e => write(e.target.value)}
          onKeyDown=${e => { if (e.key === "Enter") { e.preventDefault(); done(); } else if (e.key === "Escape") { e.stopPropagation(); cancel(); } }}/>
        <button class="btn" type="button" onClick=${done}>Done</button>
        <button class="btn btn-quiet" type="button" onClick=${cancel}>Cancel</button></div>`
      : html`<select class="input" aria-labelledby=${id} value=${value || ""} data-place
          onChange=${e => { if (e.target.value === NEW_PLACE) { setBefore(value || ""); setDraft(""); setWriting(true); } else onChange(e.target.value); }}>
          <option value="">No place</option>
          ${known.map(x => html`<option value=${x}>${x}</option>`)}
          <option value=${NEW_PLACE}>+ Add a new place…</option></select>`}</div>`;
}

export function AddScreen({q}) {
  const [text, setText] = useState(q.get("q") || "");
  const [res, setRes] = useState({sets: [], items: []});
  const [pick, setPick] = useState(null);
  const info = useDataInfo();
  useEffect(() => {
    const t = text.trim();
    if (!t) { setRes({sets: [], items: []}); return; }
    let live = true;
    const k = setTimeout(() => search(t, {limit: 60}).then(r => { if (live) setRes(r); }), 80);
    return () => { live = false; clearTimeout(k); };
  }, [text, info.ready]);
  return html`
    <header class="top"><button class="icon-btn back" type="button" onClick=${() => back("cards")} aria-label="Back"><${Icon} name="back"/></button><h1>Add cards</h1></header>
    <div class="search" style="margin:4px 0 18px"><${Icon} name="search"/>
      <input class="input" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" autofocus
        placeholder="Name, number or set, like bella royalty" aria-label="Find a card" value=${text} onInput=${e => setText(e.target.value)}/></div>
    ${!info.ready ? html`<p class="hint">${info.error ? "The card list couldn't load (" + info.error + "). Check the connection and reopen the app." : "Loading the card list…"}</p>` : null}
    ${res.sets.length ? html`<div class="seg" style="margin:0 0 16px">${res.sets.map(s => html`<a class="chip chip-link" href=${"#/set/s" + s.no}>Open ${s.name}</a>`)}</div>` : null}
    ${text.trim() && info.ready && !res.items.length ? html`<p class="hint">Nothing matches “${text.trim()}”. Try fewer words, or just the horse's name.</p>` : null}
    ${!text.trim() ? html`<p class="hint">Adding lots from one set? <a href="#/sets">Open the set</a> and use Check off: one tap for each card.</p>` : null}
    <div class="cards" style="--cols:var(--add-cols,3)">
      ${res.items.map(p => html`<button type="button" class="tile" key=${p.id} onClick=${() => setPick(p)}>
        <${Sleeve} p=${p}/>
        <div class="tile-meta"><div class="tile-name">${cleanName(p.name)}</div>
          <div class="tile-sub">${tileSub(p)}</div><div class="tile-sub">${p.setNo ? p.setName : ""}</div></div></button>`)}
    </div>
    ${pick ? html`<${AddSheet} p=${pick} onClose=${() => setPick(null)}/>` : null}`;
}

// how many, what condition, where: then into the collection
export function AddSheet({p, onClose, paid: asked, onAdded}) {
  const store = useDb();
  const last = store.settings.lastAdd || {}, sealed = p.kind === "sealed";
  const [cond, setCond] = useState(last.cond || "NM");
  const [qty, setQty] = useState(1);
  const [paid, setPaid] = useState(asked != null ? String(asked) : "");
  // (one of this card is in its place already: another goes to Bulk, unless somewhere else is picked)
  const [extra] = useState(() => nextToBulk(p.id));
  const [place, setPlace] = useState(extra ? BULK : last.place || ""), [picked, setPicked] = useState(false);
  const rest = !extra && qty > 1 && bulkOn() && !sealed && !inBulk({place}) ? qty - 1 : 0;
  const pr = priceOf(p);
  useEffect(() => { const k = e => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const add = () => {
    const each = paid === "" ? null : round2(Math.max(0, +paid)), c = sealed ? "NM" : cond;
    const got = addCopies({pid: p.id, cond: c, paid: each, place: place.trim(), note: "", added: new Date().toISOString()}, qty, extra && picked);
    setSetting("lastAdd", {cond: sealed ? last.cond : cond, place: inBulk({place}) ? last.place || "" : place.trim()});
    toast("Added " + cleanName(p.name) + (qty > 1 ? " ×" + qty : "") + (got.bulk ? ", " + got.bulk + " to Bulk" : inBulk({place}) ? " to Bulk" : ""), got.undo);
    if (onAdded) onAdded();
    onClose();
  };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="addTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="addTitle">${cleanName(p.name)}</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <div class="add-what"><${Sleeve} p=${p} eager/>
        <div><div class="num">${tileSub(p)}</div><div class="hint">${p.setName}</div>
          <div class="add-price num">${money(pr && pr.m)}</div><div class="hint">${priceFrom(p, pr)}</div></div></div>
      ${!sealed ? html`<div class="field"><span>Condition</span><div class="seg">${CONDITIONS.map(([k, l]) => html`<button type="button" class="chip" aria-pressed=${cond === k} onClick=${() => setCond(k)}>${l}</button>`)}</div></div>` : null}
      <div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;align-items:end">
        <div class="field"><span>How many</span><div class="stepper"><button type="button" aria-label="One fewer" onClick=${() => setQty(Math.max(1, qty - 1))}>−</button><output aria-live="polite">${qty}</output><button type="button" aria-label="One more" onClick=${() => setQty(qty + 1)}>+</button></div></div>
        <label class="field"><span>Paid each (optional)</span><input class="input" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$" value=${paid} onInput=${e => setPaid(e.target.value)}/></label>
      </div>
      <${PlacePicker} value=${place} onChange=${v => { setPlace(v); setPicked(true); }} label="Where it's kept (optional)" placeholder="Like Treasures binder"/>
      ${rest ? html`<p class="hint bulk-note">One goes ${place.trim() ? "in " + place.trim() : "in your collection"}, and the other ${rest === 1 ? "one goes" : rest + " go"} to Bulk.</p>`
        : extra && inBulk({place}) ? html`<p class="hint bulk-note">You have one already, so ${qty === 1 ? "this one goes" : "these go"} to Bulk.</p>` : null}
      <button class="btn btn-ink btn-block" type="button" onClick=${add}>Add to collection${qty > 1 ? " (" + plural(qty, "copy", "copies") + ")" : ""}</button>
    </div>`;
}
