// A card's page: the card, what it's worth and where that comes from (or your own value for it), where to buy it on eBay
// and Amazon, your copies, and the same horse's other cards in every set. A pack's, box's or book's page is the same.
import {html, useState, useEffect, Icon, Sleeve, Spark, money, plural, cleanName, tileSub, foilOf, toast, uid, round2, fmtDate, today, photosOf} from "../ui.js";
import {db, useDb, put, remove} from "../store.js";
import {useProducts, priceOf, priceFrom, printings, condName, condFactor, copyValue, CONDITIONS, ownValue, liveForCard} from "../data.js";
import {queryFor, ebayUrl} from "../shops.js";
import {ShopButtons, LiveList} from "./shop.js";
import {back} from "../nav.js";
import {AddSheet, PlacePicker} from "./add.js";
import {PhotoSheet} from "./photo.js";
import {addCopies, bulkOn, inBulk} from "../bulk.js";
import {ownPhoto} from "../photos.js";
import {useWallpaper, artOf} from "./appearance.js";

export function CardScreen({id, item}) {
  const store = useDb();
  const p = useProducts().get(id);
  const copies = store.items.filter(x => x.pid === id), copy = copies.find(x => x.id === item) || copies[0] || null;
  const [adding, setAdding] = useState(false), [editing, setEditing] = useState(null), [moving, setMoving] = useState(false), [photo, setPhoto] = useState(false), [valuing, setValuing] = useState(false);
  const [others, setOthers] = useState([]);
  const wallpaper = useWallpaper();
  useEffect(() => { let live = true; setOthers([]); printings(id).then(l => live && setOthers(l)); return () => { live = false; }; }, [id]);
  const head = html`<header class="top"><button class="icon-btn back" type="button" onClick=${() => back("cards")} aria-label="Back"><${Icon} name="back"/></button>
    <h1 class=${p && p.setName.length > 20 ? "long" : ""}>${p ? p.setName : ""}</h1></header>`;
  if (!p) return head;
  const pr = priceOf(p), foil = foilOf(p.rarity), sealed = p.kind === "sealed", wanted = store.wants.find(w => w.pid === id), q = queryFor(p), live = liveForCard(p);
  const n = copies.reduce((t, c) => t + c.qty, 0);
  return html`${head}
    <div class="slab">
      <div class="slab-case">
        <div class=${"slab-label" + (foil ? " foil-" + foil : "")}>
          <div class="slab-name">${cleanName(p.name)}</div>
          <div class="slab-grade">${n ? "×" + n : "–"}<small>${n ? "in your collection" : "not yours yet"}</small></div>
          <div class="slab-code">${tileSub(p)}</div>
        </div>
        <${Sleeve} p=${p} size="big" eager/>
      </div>
      <div>
        <p class="price-big">${money(pr && pr.m)}</p>
        <p class="hint" style="margin:6px 0 0"><span class=${"src src-" + (pr ? pr.src.toLowerCase() : "none")}>${pr ? priceFrom(p, pr) : "No price yet"}</span>${pr && pr.src === "Yours" ? " since " + fmtDate(pr.at) : pr && pr.at ? ", " + fmtDate(pr.at) : ""}${pr && pr.detail ? html`<br/>${pr.detail.charAt(0).toUpperCase() + pr.detail.slice(1)}.` : null}
          ${pr && copy && copy.cond !== "NM" && !sealed ? html`<br/>Your ${condName(copy.cond).toLowerCase()} copy: about ${money(pr.m * condFactor(copy.cond))}.` : null}</p>
        ${pr && pr.src === "Yours" && pr.was.length ? html`<${Spark} cls="chart" points=${pr.was.map(x => x[1]).concat(pr.m)} label="Your values for it over time"/>` : null}
        <p style="margin:8px 0 0"><button class="link" type="button" onClick=${() => setValuing(true)}>${pr && pr.src === "Yours" ? "Change your value" : "Set your own value"}</button>
          <a class="link" style="margin-left:16px" href=${ebayUrl(q.ebay, {sold: true})} target="_blank" rel="noopener">What it's sold for on eBay</a></p>
        <div class="btn-row">
          <button class=${"btn" + (n ? "" : " btn-ink")} type="button" onClick=${() => setAdding(true)}><${Icon} name="plus"/>${n ? "Add another" : "Add to collection"}</button>
          ${wanted ? html`<a class="btn" href="#/hunt">On your want list${wanted.target != null ? " · " + money(wanted.target) : ""}</a>`
            : html`<button class="btn" type="button" onClick=${() => toast("Added to your want list", put("wants", {id: uid(), pid: id, target: null, note: "", added: new Date().toISOString()}))}>Want it</button>`}
        </div>
        <section class="section-h"><h2>${n ? "Find another" : "Find it"}</h2></section>
        <${ShopButtons} ebay=${q.ebay} amazon=${q.amazon}/>
        ${q.wide ? html`<p class="hint" style="margin:10px 0 0">Nothing there? Try <a href=${ebayUrl(q.pick)} target="_blank" rel="noopener">pick-your-card listings</a> for ${p.setName}, or <a href=${ebayUrl(q.wide)} target="_blank" rel="noopener">${cleanName(p.name)} in any set</a>.</p>` : null}
        ${live.length ? html`<${LiveList} items=${live}/>` : null}
        ${copies.length ? html`<div class="section-h"><h2>Your copies</h2><span class="hint">${plural(n, "copy", "copies")}</span>
            <button class="btn btn-quiet copies-move" type="button" onClick=${() => setMoving(true)}><${Icon} name="move"/>Move</button></div>
          <div class="rows">${copies.map(c => html`<button type="button" class="row" key=${c.id} onClick=${() => setEditing(c)}>
            <span class="code">×${c.qty}</span>
            <span><div class="row-title">${sealed ? "Yours" : condName(c.cond)}</div>
              <div class="row-sub">${[c.place || "No place set", c.paid != null ? "paid " + money(c.paid) + " each" : "", c.note].filter(Boolean).join(" · ")}</div></span>
            <span class="row-end num">${money(copyValue(c, p) != null ? copyValue(c, p) * c.qty : null)}</span></button>`)}</div>` : null}
        ${p.note ? html`<div class="section-h"><h2>About it</h2></div><p class="hint" style="margin:0">${p.note}</p>` : null}
        <div class="btn-row"><button class="btn btn-quiet" type="button" onClick=${() => setPhoto(true)}><${Icon} name="camera"/>${ownPhoto(p.id) ? "Your photo" : "Add your photo"}</button>
          ${photosOf(p).length ? html`<button class="btn btn-quiet" type="button" disabled=${wallpaper.busy} onClick=${async () => wallpaper.use(await artOf(p.id))}><${Icon} name="image"/>Make it the wallpaper</button>` : null}</div>
      </div>
    </div>
    ${others.length ? html`<div class="section-h"><h2>${cleanName(p.name).replace(/\s*\([^)]*\)/g, "")} in every set</h2><span class="hint">${plural(others.length, "other card")}</span></div>
      <div class="cards" style="--cols:var(--add-cols,3)">${others.slice(0, 60).map(o => html`<a class="tile" key=${o.id} href=${"#/card/" + o.id}>
        <${Sleeve} p=${o}/>
        <div class="tile-meta"><div class="tile-name">${o.setName}</div><div class="tile-sub">${tileSub(o)}</div><div class="tile-price">${store.items.some(x => x.pid === o.id) ? "Have it" : money(priceOf(o)?.m)}</div></div></a>`)}</div>` : null}
    ${adding ? html`<${AddSheet} p=${p} onClose=${() => setAdding(false)}/>` : null}
    ${editing ? html`<${EditSheet} p=${p} c=${editing} onClose=${() => setEditing(null)}/>` : null}
    ${moving ? html`<${MoveSheet} p=${p} copies=${copies} start=${copy} onClose=${() => setMoving(false)}/>` : null}
    ${valuing ? html`<${ValueSheet} p=${p} onClose=${() => setValuing(false)}/>` : null}
    ${photo ? html`<${PhotoSheet} p=${p} onClose=${() => setPhoto(false)}/>` : null}`;
}

// ---------- your own value for a card: used everywhere instead of the tracker's, with the ones before it kept ----------
export function setValue(pid, v) {
  const was = ownValue(pid), day = today(), id = "v" + pid;
  if (v == null) return remove("values", id);
  const past = was ? (was.was || []).filter(x => x[0] !== was.at).concat([[was.at, was.v]]).slice(-60) : [];
  return put("values", {id, pid, v, at: day, was: past.filter(x => x[0] !== day)});
}
function ValueSheet({p, onClose}) {
  const mine = ownValue(p.id);
  const [v, setV] = useState(mine ? String(mine.v) : "");
  const save = x => { toast(x == null ? "Back to the tracker's value" : "Your value: " + money(x), setValue(p.id, x)); onClose(); };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="valueTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="valueTitle">What's it worth?</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <p class="hint" style="margin-top:0">${[cleanName(p.name), tileSub(p), p.setName].filter(Boolean).join(" · ")}. ${p.value != null ? "The tracker says " + money(p.value) + " (" + priceFrom(p, {src: p.src}).toLowerCase() + ")." : "The tracker has no price for it."} Your value is for one near mint copy, and counts everywhere: your collection, the sets and the hunt.</p>
      <label class="field"><span>Your value</span><input class="input" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$" value=${v} onInput=${e => setV(e.target.value)} style="max-width:12rem" autofocus/></label>
      <div class="btn-row"><button class="btn btn-ink" type="button" disabled=${v === "" || !(+v >= 0)} onClick=${() => save(round2(+v))}>Save</button>
        <a class="btn" href=${ebayUrl(queryFor(p).ebay, {sold: true})} target="_blank" rel="noopener"><${Icon} name="link"/>Check eBay's sold prices</a>
        ${mine ? html`<button class="btn btn-quiet" type="button" onClick=${() => save(null)}>Use the tracker's</button>` : null}</div>
    </div>`;
}

// ---------- moving copies to another place: some of them (the rest stay) or all; onto a copy just like them that's
// already there, else a copy of their own ----------
export const placeKey = s => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
const sameCopy = (a, b) => a.pid === b.pid && a.cond === b.cond && (a.paid ?? null) === (b.paid ?? null);
// n of copy c to place `to`: undoes itself
export function moveCopies(c, n, to) {
  const place = String(to || "").trim().replace(/\s+/g, " ");
  const there = db.items.find(x => x.id !== c.id && sameCopy(x, c) && placeKey(x.place) === placeKey(place));
  const undos = [];
  if (n >= c.qty) {
    if (there) { undos.push(put("items", Object.assign({}, there, {qty: there.qty + c.qty}))); undos.push(remove("items", c.id)); }
    else undos.push(put("items", Object.assign({}, c, {place})));
  } else {
    undos.push(put("items", Object.assign({}, c, {qty: c.qty - n})));
    undos.push(there ? put("items", Object.assign({}, there, {qty: there.qty + n})) : put("items", Object.assign({}, c, {id: uid(), qty: n, place})));
  }
  return () => undos.reverse().forEach(u => u());
}
const copyWords = c => condName(c.cond);
function MoveSheet({p, copies, start, onClose}) {
  const [from, setFrom] = useState((copies.find(c => start && c.id === start.id) || copies[0]).id);
  const c = copies.find(x => x.id === from) || copies[0];
  const [n, setN] = useState(c.qty);
  const [to, setTo] = useState("");
  const pick = x => { setFrom(x.id); setN(x.qty); };
  const ok = c && n >= 1 && n <= c.qty && !!placeKey(to) && placeKey(to) !== placeKey(c.place);
  const move = () => {
    if (!ok) return;
    const undo = moveCopies(c, n, to);
    toast("Moved " + plural(n, "copy", "copies") + " of " + cleanName(p.name) + " to " + to.trim(), undo);
    onClose();
  };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet move-sheet" role="dialog" aria-modal="true" aria-labelledby="moveTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="moveTitle">Move copies</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <p class="hint" style="margin-top:0">${cleanName(p.name)}${p.number ? " · " + p.number : ""}</p>
      ${copies.length > 1 ? html`<div class="field"><span>Which copies</span><div class="rows">${copies.map(x => html`<button type="button" class="row" key=${x.id} aria-pressed=${x.id === c.id} onClick=${() => pick(x)}>
          <span class="filter-tick" aria-hidden="true">${x.id === c.id ? "✓" : ""}</span>
          <span><div class="row-title">×${x.qty} · ${copyWords(x)}</div><div class="row-sub">${x.place || "No place set"}</div></span></button>`)}</div></div>`
        : html`<p class="hint">×${c.qty} · ${copyWords(c)} · now in ${c.place || "no place"}</p>`}
      ${c.qty > 1 ? html`<div class="field"><span>How many to move</span><div class="stepper">
          <button type="button" aria-label="One fewer" disabled=${n <= 1} onClick=${() => setN(Math.max(1, n - 1))}>−</button><output aria-live="polite">${n}</output>
          <button type="button" aria-label="One more" disabled=${n >= c.qty} onClick=${() => setN(Math.min(c.qty, n + 1))}>+</button></div>
          <span class="hint">of ${c.qty}${n < c.qty ? "; " + plural(c.qty - n, "stays", "stay") + " in " + (c.place || "no place") : ""}</span></div>` : null}
      <${PlacePicker} value=${to} onChange=${setTo} label="Move to" placeholder="Like Treasures binder"/>
      <button class="btn btn-ink btn-block" type="button" disabled=${!ok} onClick=${move}>${ok ? "Move " + plural(n, "copy", "copies") + " to " + to.trim() : "Choose where they go"}</button>
    </div>`;
}

// changing a copy: how many, condition, place, price paid, a note; or out of the collection
function EditSheet({p, c, onClose}) {
  const [qty, setQty] = useState(c.qty), [cond, setCond] = useState(c.cond), [note, setNote] = useState(c.note || "");
  const [place, setPlace] = useState(c.place || ""), [paid, setPaid] = useState(c.paid == null ? "" : String(c.paid));
  // (more of a card that's in its place: the extra ones go to Bulk)
  const extra = bulkOn() && p.kind !== "sealed" && !inBulk({place}) ? Math.max(0, qty - c.qty) : 0;
  const save = () => {
    const rec = Object.assign({}, c, {qty: qty - extra, cond, place: place.trim(), paid: paid === "" ? null : round2(+paid), note: note.trim()});
    const undo = put("items", rec), more = extra ? addCopies(Object.assign({}, rec, {note: "", added: new Date().toISOString()}), extra) : null;
    toast(extra ? "Saved. " + plural(extra, "copy", "copies") + " added to Bulk" : "Saved", () => { if (more) more.undo(); undo(); });
    onClose();
  };
  const drop = () => { toast("Removed " + plural(c.qty, "copy", "copies") + " of " + cleanName(p.name), remove("items", c.id)); onClose(); };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="editTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="editTitle">Your copy</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      ${p.kind !== "sealed" ? html`<div class="field"><span>Condition</span><div class="seg">${CONDITIONS.map(([k, l]) => html`<button type="button" class="chip" aria-pressed=${cond === k} onClick=${() => setCond(k)}>${l}</button>`)}</div></div>` : null}
      <div style="display:grid;grid-template-columns:auto minmax(0,1fr);gap:16px;align-items:end">
        <div class="field"><span>How many</span><div class="stepper"><button type="button" aria-label="One fewer" onClick=${() => setQty(Math.max(1, qty - 1))}>−</button><output>${qty}</output><button type="button" aria-label="One more" onClick=${() => setQty(qty + 1)}>+</button></div></div>
        <label class="field"><span>Paid each</span><input class="input" type="number" min="0" step="0.01" inputmode="decimal" placeholder="$" value=${paid} onInput=${e => setPaid(e.target.value)}/></label>
      </div>
      ${extra ? html`<p class="hint bulk-note">The ${extra === 1 ? "extra one goes" : extra + " extra ones go"} to Bulk.</p>` : null}
      <${PlacePicker} value=${place} onChange=${setPlace} label="Where it's kept" placeholder="Like Treasures binder"/>
      <label class="field"><span>Note</span><input class="input" value=${note} maxlength="200" placeholder="Like: from the birthday tin" onInput=${e => setNote(e.target.value)}/></label>
      <div class="btn-row"><button class="btn btn-ink" type="button" onClick=${save}>Save</button><button class="btn btn-quiet" type="button" onClick=${drop}><${Icon} name="trash"/>Remove</button></div>
    </div>`;
}
