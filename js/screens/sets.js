// The sets: all 21, each dressed in its cards' own colors, with how far along you are; and checklists of your own (every
// Bella card, say). A set's page lays it out as binder pages, down the screen or flipped through like a real binder, with
// what's missing faded; its shinies, promos and extras can be left out; and Check off adds a card with one tap.
import {html, useState, useEffect, useMemo, Icon, Sleeve, money, moneyBig, plural, cleanName, labelOf, tileSub, codeIn, toast, uid, fmtDate} from "../ui.js";
import {useDb, put, remove} from "../store.js";
import {setsNow, setNow, cardsOfSet, printings, productNow, search, priceOf, useDataInfo, useProducts, ruleCards, PARTS} from "../data.js";
import {faceOf} from "../looks.js";
import {TEMPLATES, hasRules, rulesSummary, RulesEditor, RulesPreview, RulesSheet} from "./rules.js";
import {back, go} from "../nav.js";
import {arrange, moved, saveLayout, copy, copied, pasted, newPack, newGap, newCopy, newHold, fitOf, filled, perOf, colsOf, pageMinOf, pocketName, BinderSheet, PackPicker, ArrangeBar, PackArt, PackHold, FitSheet, HoldSheet, dragPocket, holdScroll, FlipBinder, ZoomCard, lookOf} from "./binder.js";

export const ownedPids = items => { const s = new Set(); for (const x of items) if (x.qty > 0) s.add(x.pid); return s; };
const worthOf = p => { const pr = priceOf(p); return pr ? pr.m : null; };

// what you've chosen for a set, or how every set starts (kept only once you change something: "s9" is Treasures on every device)
export function listFor(id, lists) {
  const kept = lists.find(l => l.id === id);
  if (kept) return kept;
  const m = /^s(\d+)$/.exec(id || ""), s = m && setNow(+m[1]);
  return s ? {id, kind: "set", setId: s.no, name: s.name, skip: []} : null;
}
const nameOf = l => l.kind === "set" ? (setNow(l.setId) || l).name : l.name;
// which parts of a set count: {shiny, promo, extra} (all of them, unless left out)
const counts = (list, p) => p.part === "card" || list[p.part] !== false;

// a checklist's cards, in order
export function cardsFor(list, ruled) {
  if (!list) return null;
  let out;
  if (list.kind === "set") {
    out = cardsOfSet(list.setId).filter(p => counts(list, p));
    const seen = new Set(out.map(p => p.id));
    out = out.concat((list.extras || []).map(productNow).filter(p => p && !seen.has(p.id) && seen.add(p.id)));
  } else {
    const seen = new Set((ruled || []).map(p => p.id));
    out = (ruled || []).concat((list.pids || []).map(productNow).filter(p => p && !seen.has(p.id) && seen.add(p.id)));
  }
  const skip = new Set(list.skip || []);
  return out.filter(p => !skip.has(p.id));
}
export function useChecklist(list) {
  const info = useDataInfo();
  const [ruled, setRuled] = useState(null);
  const rules = list && list.kind === "custom" && hasRules(list.rules) ? JSON.stringify(list.rules) : "";
  useEffect(() => { if (!rules || !info.ready) { setRuled(rules ? null : []); return; } let live = true; ruleCards(JSON.parse(rules)).then(r => live && setRuled(r.items)); return () => { live = false; }; }, [rules, info.ready]);
  return useMemo(() => !info.ready || !list || (list.kind === "custom" && ruled === null) ? null : cardsFor(list, ruled), [list, ruled, info.ready]);
}
export function progressOf(cards, owned) {
  let have = 0, toGo = 0, worth = 0;
  for (const p of cards) { const w = worthOf(p) || 0; if (owned.has(p.id)) { have++; worth += w; } else toGo += w; }
  return {have, total: cards.length, toGo, worth};
}

// ---------- all the sets ----------
export function SetsScreen() {
  const store = useDb();
  const info = useDataInfo();
  const owned = useMemo(() => ownedPids(store.items), [store.items]);
  const rows = useMemo(() => !info.ready ? [] : setsNow().map(s => { const list = listFor("s" + s.no, store.lists); return {s, list, pr: progressOf(cardsFor(list), owned)}; }), [info.ready, store.lists, owned]);
  const have = rows.reduce((t, r) => t + r.pr.have, 0), total = rows.reduce((t, r) => t + r.pr.total, 0);
  const now = rows.filter(r => r.list.follow || (r.list.follow !== false && r.pr.have > 0)).sort((a, b) => (b.pr.have / b.pr.total === 1 ? -1 : b.pr.have / b.pr.total) - (a.pr.have / a.pr.total === 1 ? -1 : a.pr.have / a.pr.total));
  const mine = store.lists.filter(l => l.kind === "custom").sort((a, b) => String(b.added).localeCompare(String(a.added)));
  return html`<header class="top"><h1>Sets</h1><a class="icon-btn" href="#/new-list" aria-label="Make a checklist"><${Icon} name="plus"/></a></header>
    ${rows.length ? html`<section class="worth" style="grid-template-columns:minmax(0,1fr)" aria-label="Every set together">
      <div class="worth-value">${have.toLocaleString()}<span class="worth-of"> of ${total.toLocaleString()}</span></div>
      <div class="bar" style="height:10px;margin:6px 0 4px"><i style=${"width:" + 100 * have / total + "%"}></i></div>
      <div class="worth-sub">cards, stickers and promos across ${rows.length} sets</div></section>` : html`<p class="hint">${info.error ? "The card list couldn't load." : "Loading the sets…"}</p>`}
    ${now.length ? html`<section class="section-h"><h2>Working on</h2></section><div class="set-now">${now.map(r => html`<${SetTile} key=${r.s.no} r=${r} big/>`)}</div>` : null}
    <section class="section-h"><h2>Your checklists</h2></section>
    ${mine.length ? html`<div class="rows">${mine.map(l => html`<${ListRow} key=${l.id} list=${l} owned=${owned}/>`)}</div>`
      : html`<p class="hint" style="margin-top:0">Follow a favorite horse through every set, or collect all the promos.</p>`}
    <div class="btn-row" style="margin-top:12px"><a class="btn" href="#/new-list"><${Icon} name="list"/>Make a checklist</a></div>
    <section class="section-h"><h2>Every set</h2><span class="hint">in the order they came out</span></section>
    <div class="set-grid">${rows.map(r => html`<${SetTile} key=${r.s.no} r=${r}/>`)}</div>`;
}
// a set, framed like its cards
function SetTile({r, big}) {
  const {s, pr} = r, done = pr.have === pr.total;
  return html`<a class=${"set-tile" + (big ? " set-tile-big" : "")} href=${"#/set/s" + s.no} style=${faceOf(s.theme).style}>
    <span class="set-tile-in"><b>${s.name}</b><small>${big ? done ? "Complete!" : plural(pr.total - pr.have, "card") + " to go, about " + moneyBig(pr.toGo) : s.year}</small>
      <span class="set-tile-n">${pr.have}<i>/${pr.total}</i></span><span class=${"bar" + (done ? " done" : "")}><i style=${"width:" + 100 * pr.have / pr.total + "%"}></i></span></span></a>`;
}
function ListRow({list, owned}) {
  const cards = useChecklist(list), pr = cards ? progressOf(cards, owned) : null, done = pr && pr.total && pr.have === pr.total;
  return html`<a class="row" href=${"#/set/" + list.id} style="grid-template-columns:auto minmax(0,1fr)"><span class="code"><${Icon} name="list"/></span>
    <span style="display:grid;gap:6px"><span style="display:flex;justify-content:space-between;gap:10px"><span class="row-title">${list.name}</span><span class="num">${pr ? pr.have + " of " + pr.total : ""}</span></span>
      <span class=${"bar" + (done ? " done" : "")}><i style=${"width:" + (pr && pr.total ? 100 * pr.have / pr.total : 0) + "%"}></i></span>
      <span class="row-sub">${!pr ? "…" : done ? "Finished" : plural(pr.total - pr.have, "card") + " to go, about " + moneyBig(pr.toGo)}</span></span></a>`;
}

// ---------- one set ----------
export function SetScreen({id}) {
  const store = useDb();
  const info = useDataInfo();
  const list = info.ready ? listFor(id, store.lists) : null;
  const cards = useChecklist(list);
  const owned = useMemo(() => ownedPids(store.items), [store.items]);
  const [show, setShow] = useState("all");
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState(null);          // "binder", "pack" (adding pack art), "fit" (cutting it to fit), "hold" (a stand-in's name), "rules"
  const [arranging, setArranging] = useState(false);
  const [checking, setChecking] = useState(false);   // checking cards off: a tap adds one, or takes it back out
  const [picked, setPicked] = useState(null);        // the pocket being moved (its key)
  const [placing, setPlacing] = useState(null);      // a new empty spot or pack art waiting for its pocket: {key, what, label};
                                                     // or a copy being pasted, in each pocket tapped: {paste, what, n}
  const [clip, setClip] = useState(copied);          // what's copied to paste (from this binder or another)
  const [zoomAt, setZoomAt] = useState(null);        // flipping: the card up close (its place among the pockets)
  const [undo, setUndo] = useState(null);
  const layout = list && list.layout;
  const slots = useMemo(() => arrange(cards, layout), [cards, layout]);
  const prods = useProducts();
  const copies = useMemo(() => { const m = new Map(); for (const x of store.items) if (x.qty > 0) m.set(x.pid, (m.get(x.pid) || 0) + x.qty); return m; }, [store.items]);
  const full = useMemo(() => filled(slots, copies), [slots, copies]);
  useEffect(() => arranging ? holdScroll() : undefined, [arranging]);
  const head = (title, more) => html`<header class="top"><button class="icon-btn back" type="button" onClick=${() => back("sets")} aria-label="Back"><${Icon} name="back"/></button><h1 class=${title.length > 17 ? "long" : ""}>${title}</h1>${more}</header>`;
  if (!list) return html`${head("Set")}<p class="hint">${info.ready ? "That checklist isn't here any more." : info.error ? "The card list couldn't load." : "Loading…"}</p>`;
  const s = list.kind === "set" ? setNow(list.setId) : null, name = nameOf(list);
  const keep = o => put("lists", Object.assign({added: new Date().toISOString()}, list, o));
  const pr = cards ? progressOf(cards, owned) : null;
  const parts = s ? PARTS.filter(([k]) => cardsOfSet(s.no).some(p => p.part === k)) : [];
  // (still need, have: just the cards, filling the pages in order)
  const shown = show === "all" ? slots : slots.filter(x => x.card && !x.copy && (show === "need" ? !owned.has(x.card.id) : owned.has(x.card.id)));
  const per = perOf(list), cols = colsOf(per), pages = [];
  for (let i = 0; i < shown.length; i += per) pages.push(shown.slice(i, i + per));
  // arranging: drag a pocket where it goes, or tap it, then the pocket it goes in
  const keys = slots.map(x => x.key), keyOf = new Map(keys.map(k => [String(k), k]));
  const commit = (next, labels, fits) => { const u = saveLayout(list, next, undefined, labels, fits); setUndo(() => u); };
  const drop = (a, b) => { if (keyOf.has(a) && keyOf.has(b)) commit(moved(keys, keyOf.get(a), keyOf.get(b))); setPicked(null); };
  const tap = slot => {
    // (a new empty spot or pack art goes in the pocket tapped; what was there shifts along)
    if (placing && placing.paste) { const c = pasted(list, keys, slot.key, placing.paste); commit(c.keys, c.labels, c.fits); setPlacing(Object.assign({}, placing, {n: placing.n + 1})); return; }
    if (placing) { const next = keys.slice(); next.splice(next.indexOf(slot.key), 0, placing.key); commit(next, placing.label != null ? {[placing.key]: placing.label} : null); setPlacing(null); return; }
    if (picked == null) { setPicked(slot.key); return; }
    if (picked !== slot.key) commit(moved(keys, picked, slot.key));
    setPicked(null);
  };
  const place = (key, what, label) => { setPicked(null); setSheet(null); setPlacing({key, what, label}); };
  const paste = c => { if (!c) return; setPicked(null); setPlacing({paste: c, what: c.what, n: 0}); };
  const copyPicked = () => { const c = copy(list, slots.find(x => x.key === picked)); setClip(c); paste(c); };
  // an extra copy: next to the one picked, then picked itself, to go where it's tapped
  const addCopy = () => {
    const slot = slots.find(x => x.key === picked);
    if (!slot || !slot.card) return;
    const k = newCopy(slot.card.id), next = keys.slice();
    next.splice(next.indexOf(picked) + 1, 0, k);
    commit(next);
    setPicked(k);
  };
  const endArranging = () => { setArranging(false); setPicked(null); setPlacing(null); setUndo(null); };
  const flipView = list.view === "flip" && !arranging;   // (arranging: the pages down the screen, to drag between)
  // checking off: a card you haven't got goes in (near mint, where you last put one); one you have comes back out, unless
  // there's more to it than that (several copies): then its page opens
  const check = p => {
    const mine = store.items.filter(x => x.pid === p.id);
    if (!mine.length) { const last = store.settings.lastAdd || {}; toast("Got " + cleanName(p.name) + (p.number ? " " + p.number : ""), put("items", {id: uid(), pid: p.id, cond: "NM", qty: 1, paid: null, place: last.place || "", note: "", added: new Date().toISOString()})); return; }
    if (mine.length > 1 || mine[0].qty > 1) { go("card/" + p.id); return; }
    toast("Took " + cleanName(p.name) + " back out", remove("items", mine[0].id));
  };
  // (flipping: a tap on a card shows it up close, then the next pocket and the next)
  const zoomable = flipView ? shown.filter(x => x.card || x.pack) : [];
  const pocket = (slot, bare) => {
    const have = slot.card ? full.get(slot.key) : false, on = picked === slot.key, p = slot.card;
    const cls = "pocket" + (slot.card && !have ? " missing" : "") + (slot.pack ? " pocket-pack" : "") + (slot.hold ? " pocket-hold" : "") + (slot.gap ? " pocket-gap" : "") + (on ? " picked" : "") + (checking && p ? " checking" : "");
    const inner = slot.gap ? html`<div class="sleeve"></div><div class="pocket-tag"><span>Empty spot</span></div>`
      : slot.pack ? html`<${PackArt} p=${prods.get(slot.pack) || null} fit=${fitOf(list, slot.key)}/><div class="pocket-tag"><span>Pack art</span></div>`
      : slot.hold ? html`<${PackHold} label=${(list.labels || {})[slot.key]}/><div class="pocket-tag"><span>Pack art (stand-in)</span></div>`
      : html`<${Sleeve} p=${p}/>${checking ? html`<span class="tickmark" aria-hidden="true">${have ? html`<${Icon} name="check"/>` : null}</span>` : null}
        <div class="pocket-tag"><span>${[p.number ? codeIn(p) : "", s && p.part === "card" ? "" : s ? labelOf(p) : p.setName].filter(Boolean).join(" ") || labelOf(p)}${slot.copy ? " (extra)" : ""}</span>${have ? null : html`<b class="num">${worthOf(p) != null ? money(worthOf(p)) : ""}</b>`}</div>
        <div class="pocket-name">${cleanName(p.name)}</div>`;
    if (arranging) return html`<button type="button" class=${cls} key=${slot.key} data-key=${String(slot.key)} aria-pressed=${on} aria-label=${pocketName(slot)}
      onPointerDown=${placing ? null : e => dragPocket(e, drop)} onClick=${() => tap(slot)}>${inner}</button>`;
    if (checking && p) return html`<button type="button" class=${cls} key=${slot.key} aria-pressed=${!!have} aria-label=${pocketName(slot)} onClick=${() => check(p)}>${inner}</button>`;
    if (slot.gap || slot.hold) return html`<div class=${cls} key=${slot.key}>${inner}</div>`;
    if (bare) return html`<button type="button" class=${cls} key=${slot.key} title=${pocketName(slot)} aria-label=${"Up close: " + pocketName(slot)} onClick=${() => setZoomAt(zoomable.indexOf(slot))}>${inner}</button>`;
    return html`<a class=${cls} key=${slot.key} href=${"#/card/" + (slot.pack || p.id)}>${inner}</a>`;
  };
  const pressed = k => pr && k === "need" ? pr.total - pr.have : pr && k === "have" ? pr.have : null;
  return html`${head(name, html`
      ${s ? html`<a class="icon-btn" href=${"#/shop/" + s.no} aria-label=${"Shop for " + name}><${Icon} name="shop"/></a>` : null}
      <button class="icon-btn" type="button" aria-label="Binder layout" onClick=${() => setSheet("binder")}><${Icon} name="gear"/></button>`)}
    ${pr ? html`<section class=${"set-hero" + (flipView ? " set-hero-slim" : "")}>
      <div class="set-hero-n">${pr.have}<span> of ${pr.total}</span></div>
      <div class=${"bar" + (pr.total && pr.have === pr.total ? " done" : "")}><i style=${"width:" + (pr.total ? 100 * pr.have / pr.total : 0) + "%"}></i></div>
      <div class="set-hero-sub">${pr.have === pr.total && pr.total ? "Finished. Every card is in!" : plural(pr.total - pr.have, "card") + " to go, about " + moneyBig(pr.toGo)}${pr.worth && !flipView ? " · yours are worth " + moneyBig(pr.worth) : ""}</div>
      ${s && !flipView ? html`<div class="set-hero-sub">${[s.date.length > 4 ? "Out " + fmtDate(s.date + "-15").replace(/ \d+,/, "") : s.no === 21 ? "Never released: trial prints from 2013" : s.year].join("")}</div>` : null}</section>` : html`<p class="hint">Laying out the binder…</p>`}
    <div class="view-bar">
      <div class="seg two" role="group" aria-label="Show it as">
        <button type="button" class="chip" aria-pressed=${list.view !== "flip"} onClick=${() => keep({view: "scroll"})}><${Icon} name="sets"/>Pages</button>
        <button type="button" class="chip" aria-pressed=${list.view === "flip"} onClick=${() => keep({view: "flip"})}><${Icon} name="binder"/>Flip binder</button></div>
      <button type="button" class="chip check-btn" aria-pressed=${checking} onClick=${() => { endArranging(); setChecking(!checking); }}><${Icon} name="check"/>${checking ? "Done" : "Check off"}</button></div>
    ${checking ? html`<p class="hint" role="status" style="margin:-6px 0 14px">Tap a card to add it to your collection. Tap it again to take it back out.</p>` : null}
    <div class="seg" role="group" aria-label="Show" style="margin:0 0 18px">
      ${[["all", "Every card"], ["need", "Still need"], ["have", "Have"]].map(([k, l]) => html`<button type="button" class="chip" key=${k} aria-pressed=${show === k} onClick=${() => { setShow(k); if (k !== "all") endArranging(); }}>${l}${pressed(k) != null ? html`<span class="chip-n">${pressed(k)}</span>` : null}</button>`)}
      ${parts.map(([k, l]) => html`<button type="button" class="chip chip-part" key=${k} aria-pressed=${list[k] !== false} title=${(list[k] !== false ? "Leave out the " : "Put back the ") + (k === "extra" ? "stickers, tattoos and inserts" : l.toLowerCase())} onClick=${() => keep({[k]: list[k] === false})}>${list[k] !== false ? html`<${Icon} name="check"/>` : null}${l}</button>`)}
    </div>
    ${list.kind === "custom" ? html`<p class="hint rules-line">${hasRules(list.rules) ? rulesSummary(list.rules) : "Add cards with the button below, or build it from names, types and sets."}
      <button type="button" class="link" onClick=${() => setSheet("rules")}>${hasRules(list.rules) ? "Change" : "Build it from rules"}</button></p>` : null}
    ${flipView ? html`<${FlipBinder} key=${list.id + ":" + per + show} pages=${pages} per=${per} cols=${cols} pocket=${x => pocket(x, true)} look=${lookOf(list, s && s.theme)}/>`
    : html`<div class=${"binder" + (arranging ? " arranging" : "") + (placing ? " placing" : "")} style=${"--cols:" + cols + ";--page-min:" + pageMinOf(per) + "px"}>${pages.map((pg, n) => html`<section class="page" key=${n} aria-label=${"Page " + (n + 1)}>
      <div class="page-n">Page ${n + 1}</div>
      <div class=${"pockets" + (cols >= 4 ? " dense" : "")}>${pg.map(x => pocket(x))}</div>
    </section>`)}</div>`}
    ${cards && !shown.length ? html`<p class="hint">${show === "need" ? "Nothing missing." : "None yet."}</p>` : null}
    <div class="btn-row" style="margin-top:28px"><button class="btn" type="button" onClick=${() => setAdding(true)}><${Icon} name="plus"/>Add something else to this binder</button>
      ${list.kind === "custom" ? html`<button class="btn btn-quiet" type="button" onClick=${() => { toast("Removed " + list.name, remove("lists", list.id)); go("sets"); }}><${Icon} name="trash"/>Delete this checklist</button>`
        : html`<button class="btn btn-quiet" type="button" aria-pressed=${!!list.follow} onClick=${() => keep({follow: !(list.follow || (list.follow !== false && pr && pr.have > 0))})}><${Icon} name="star"/>${list.follow || (list.follow !== false && pr && pr.have > 0) ? "Stop working on this set" : "Work on this set"}</button>`}</div>
    ${adding ? html`<${PickCards} list=${list} keep=${keep} onClose=${() => setAdding(false)}/>` : null}
    ${zoomAt != null && zoomable[zoomAt] ? html`<${ZoomCard} at=${zoomAt} onAt=${setZoomAt} onClose=${() => setZoomAt(null)}
      items=${zoomable.map(x => ({key: x.key, p: x.card || prods.get(x.pack) || null, pack: !!x.pack, fit: fitOf(list, x.key), have: x.card ? full.get(x.key) : true}))}/>` : null}
    ${sheet === "binder" ? html`<${BinderSheet} list=${list} theme=${s && s.theme} onClose=${() => setSheet(null)} onArrange=${() => { setShow("all"); setChecking(false); setArranging(true); setSheet(null); }}/>` : null}
    ${sheet === "rules" ? html`<${RulesSheet} list=${list} onClose=${() => setSheet(null)}/>` : null}
    ${sheet === "pack" ? html`<${PackPicker} list=${list} name=${name} onPick=${p => place(newPack(p.id), "pack art")} onHold=${label => place(newHold(), "stand-in", label)} onClose=${() => setSheet(null)}/>` : null}
    ${sheet === "hold" && picked != null && String(picked).startsWith("hold:") ? html`<${HoldSheet} list=${list} slotKey=${picked} onClose=${() => { setSheet(null); setPicked(null); }}/>` : null}
    ${sheet === "fit" && picked != null && String(picked).startsWith("pack:") ? html`<${FitSheet} list=${list} slotKey=${picked} p=${prods.get(+String(picked).split(":")[1]) || null}
      onClose=${() => { setSheet(null); setPicked(null); }}/>` : null}
    ${arranging && !sheet ? html`<${ArrangeBar} picked=${picked == null ? null : slots.find(x => x.key === picked)} placing=${placing} clip=${clip} onCancel=${() => setPlacing(null)}
      onCopy=${copyPicked} onPaste=${() => paste(clip)}
      onAddPack=${() => setSheet("pack")} onAddGap=${() => place(newGap(), "empty spot")} onAdjust=${() => setSheet("fit")} onRename=${() => setSheet("hold")}
      onRemove=${() => { const u = saveLayout(list, keys, picked); setUndo(() => u); setPicked(null); }} onAddCopy=${addCopy} onLeaveOut=${() => { const slot = slots.find(x => x.key === picked); if (slot && slot.card) toast("Left out " + cleanName(slot.card.name), keep({skip: (list.skip || []).concat(slot.card.id)})); setPicked(null); }} onLeave=${() => setPicked(null)}
      onUndo=${undo ? () => { undo(); setUndo(null); setPicked(null); if (placing && placing.paste) setPlacing(Object.assign({}, placing, {n: Math.max(0, placing.n - 1)})); } : null} onDone=${endArranging}/>` : null}`;
}

// ---------- a checklist of your own ----------
export function NewListScreen() {
  const [name, setName] = useState("");
  const [rules, setRules] = useState({});
  const make = () => {
    const id = uid(), rec = {id, kind: "custom", name: name.trim() || (rules.words ? "Every " + rules.words.trim() : "My checklist"), pids: [], added: new Date().toISOString()};
    if (hasRules(rules)) rec.rules = rules;
    put("lists", rec);
    go("set/" + id);
  };
  return html`<header class="top"><button class="icon-btn back" type="button" onClick=${() => back("sets")} aria-label="Back"><${Icon} name="back"/></button><h1>New checklist</h1></header>
    <div class="field"><span>Start from</span><div class="seg" role="group" aria-label="Start from">${TEMPLATES.map(t => html`<button type="button" class="chip" key=${t.name} onClick=${() => { setName(t.name); setRules(t.rules); }}>${t.name}</button>`)}</div></div>
    <${RulesEditor} rules=${rules} onChange=${setRules}/>
    <${RulesPreview} rules=${rules}/>
    <label class="field"><span>Name it</span><input class="input" value=${name} onInput=${e => setName(e.target.value)} placeholder=${rules.words ? "Every " + rules.words : "My checklist"}/></label>
    <button class="btn btn-ink" type="button" onClick=${make}>Make the checklist</button>
    <p class="hint">You can add single cards afterwards, and change the rules any time.</p>`;
}

// adding to a binder: a card from another set, a promo, a pack
function PickCards({list, keep, onClose}) {
  const [text, setText] = useState("");
  const [res, setRes] = useState([]);
  useEffect(() => { const t = text.trim(); if (!t) { setRes([]); return; } let live = true; const k = setTimeout(() => search(t, {limit: 60, cards: true}).then(r => live && setRes(r.items)), 100); return () => { live = false; clearTimeout(k); }; }, [text]);
  const key = list.kind === "set" ? "extras" : "pids", on = new Set(list[key] || []);
  const addAll = async p => { const l = [p].concat(await printings(p.id)).map(x => x.id).filter(x => !on.has(x)); toast("Added " + plural(l.length, "card"), keep({[key]: (list[key] || []).concat(l)})); };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pickTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="pickTitle">Add to ${nameOf(list)}</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <p class="hint" style="margin-top:0">${list.kind === "set" ? "Anything else you keep with this set, like a promo from another one." : "Find a card, then add it, or that horse's card from every set."}</p>
      <div class="search" style="margin:0 0 14px"><${Icon} name="search"/><input class="input" type="search" placeholder="Name, number or set" value=${text} onInput=${e => setText(e.target.value)} autofocus aria-label="Find a card"/></div>
      <div class="rows">${res.map(p => html`<div class="row" key=${p.id}>
        <span style="width:44px"><${Sleeve} p=${p}/></span>
        <span><div class="row-title">${cleanName(p.name)}</div><div class="row-sub">${[tileSub(p), p.setName].filter(Boolean).join(" · ")}</div></span>
        <span class="row-end" style="display:grid;gap:6px"><button class="btn btn-quiet btn-s" type="button" disabled=${on.has(p.id)} onClick=${() => toast("Added " + cleanName(p.name), keep({[key]: (list[key] || []).concat(p.id)}))}>${on.has(p.id) ? "Added" : "Add"}</button>
          ${list.kind === "custom" ? html`<button class="btn btn-quiet btn-s" type="button" onClick=${() => addAll(p)}>Every set</button>` : null}</span></div>`)}</div>
    </div>`;
}
