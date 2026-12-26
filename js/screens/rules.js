// Checklists of your own built from rules. Kept on the checklist as
//   rules  {words, rarities, sets}: every card with one of these names (commas between them), of these types if any are
//          picked, from these sets if any are picked.
import {html, useState, useEffect, Icon, Sleeve, cleanName, plural, toast, tileSub} from "../ui.js";
import {put} from "../store.js";
import {ruleCards, rarityCounts, setsNow} from "../data.js";

export const TEMPLATES = [
  {name: "Every Bella", rules: {words: "Bella"}},
  {name: "Every Thunder", rules: {words: "Thunder"}},
  {name: "Every Fiona", rules: {words: "Fiona"}},
  {name: "Every Jewel", rules: {words: "Jewel"}},
  {name: "All the promos", rules: {rarities: ["Promo", "Promo Shiny"]}},
  {name: "All the lenticulars", rules: {rarities: ["Lenticular"]}},
  {name: "Stickers and tattoos", rules: {rarities: ["Sticker", "Tattoo"]}},
];
export const hasRules = r => !!r && (!!String(r.words || "").trim() || (r.rarities || []).length > 0 || (r.sets || []).length > 0);
// the types offered first (the rest behind "More types")
const MAIN = ["Regular", "Common", "Rare", "Shiny", "Promo", "Sticker"];
const and = parts => parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0] || "";
// the rules in words: "Cards named Bella, in Shiny, from Treasures and Royalty."
export function rulesSummary(r) {
  if (!hasRules(r)) return "";
  const names = String(r.words || "").split(",").map(x => x.trim()).filter(Boolean), sets = (r.sets || []).map(n => (setsNow().find(s => s.no === n) || {}).name).filter(Boolean);
  return [names.length ? "Cards named " + and(names) : "Every card", (r.rarities || []).length ? "type " + and(r.rarities) : "", sets.length ? "from " + and(sets) : "in any set"].filter(Boolean).join(", ") + ".";
}

export function RulesEditor({rules, onChange}) {
  const [all, setAll] = useState([]);
  const [more, setMore] = useState(false), [pickSets, setPickSets] = useState(false);
  useEffect(() => { rarityCounts().then(x => setAll(x.map(([name]) => name))); }, []);
  const r = rules || {}, picked = r.rarities || [], sets = r.sets || [];
  const shown = more ? all : all.filter(x => MAIN.includes(x) || picked.includes(x));
  const set = (k, v) => onChange(Object.assign({}, r, {[k]: v}));
  const toggle = (k, l, x) => set(k, l.includes(x) ? l.filter(y => y !== x) : l.concat(x));
  return html`<div class="rules">
    <label class="field"><span>Horse or character</span>
      <input class="input" placeholder="Bella" value=${r.words || ""} onInput=${e => set("words", e.target.value)} aria-label="Horse or character"/></label>
    <p class="hint">More than one? Put commas between them: Bella, Bello.</p>
    <div class="field"><span>Only these types</span>
      <div class="seg" role="group" aria-label="Only these types">${shown.map(x => html`<button type="button" class="chip" key=${x} aria-pressed=${picked.includes(x)} onClick=${() => toggle("rarities", picked, x)}>${x}</button>`)}
        ${all.length > shown.length || more ? html`<button type="button" class="chip chip-more" onClick=${() => setMore(!more)}>${more ? "Fewer types" : "More types"}</button>` : null}</div></div>
    <div class="field"><span>Only these sets</span>
      <div class="seg" role="group" aria-label="Only these sets">${setsNow().filter(s => pickSets || sets.includes(s.no)).map(s => html`<button type="button" class="chip" key=${s.no} aria-pressed=${sets.includes(s.no)} onClick=${() => toggle("sets", sets, s.no)}>${s.name}</button>`)}
        <button type="button" class="chip chip-more" onClick=${() => setPickSets(!pickSets)}>${pickSets ? "Done" : sets.length ? "More sets" : "Any set. Pick some?"}</button></div></div>
  </div>`;
}
// what the rules find: how many, and the first few
export function RulesPreview({rules}) {
  const [got, setGot] = useState(null);
  const key = JSON.stringify(rules || {});
  useEffect(() => {
    if (!hasRules(rules)) { setGot(null); return; }
    let live = true;
    const t = setTimeout(() => ruleCards(rules).then(r => live && setGot(r)), 200);
    return () => { live = false; clearTimeout(t); };
  }, [key]);
  if (!hasRules(rules)) return null;
  if (!got) return html`<p class="hint rules-found">Finding the cards…</p>`;
  return html`<div class="rules-found">
    <p><b>${got.total ? plural(got.total, "card") : "Nothing matches yet"}</b>${got.total ? "" : ""}</p>
    ${got.items.length ? html`<div class="rules-peek">${got.items.slice(0, 12).map(p => html`<div class="rules-peek-card" key=${p.id} title=${cleanName(p.name) + " " + tileSub(p) + ", " + p.setName}><${Sleeve} p=${p}/></div>`)}</div>` : null}
  </div>`;
}

// changing an existing checklist's rules
export function RulesSheet({list, onClose}) {
  const [rules, setRules] = useState(list.rules || {});
  const save = () => {
    const o = Object.assign({}, list);
    if (hasRules(rules)) o.rules = rules; else delete o.rules;
    toast("Checklist updated", put("lists", o));
    onClose();
  };
  return html`<div class="scrim" onClick=${onClose}></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rulesTitle">
      <div class="grabber"></div>
      <div class="sheet-head"><h2 id="rulesTitle">What's in it</h2><button class="icon-btn" type="button" onClick=${onClose} aria-label="Close"><${Icon} name="close"/></button></div>
      <${RulesEditor} rules=${rules} onChange=${setRules}/>
      <${RulesPreview} rules=${rules}/>
      <p class="hint">Cards you added one at a time stay in too.</p>
      <div class="btn-row"><button class="btn btn-ink" type="button" onClick=${save}>Save</button><button class="btn btn-quiet" type="button" onClick=${onClose}>Cancel</button></div>
    </div>`;
}
