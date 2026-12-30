// Bella Sara Vault: the frame. Five tabs (your cards, the sets, the shop, the hunt, what it's all worth) and the screens
// they open, by the address after # (so the phone's back gesture works): #/cards, #/card/9001, #/add, #/sets, #/set/s9, #/shop.
import {html, render, useState, useEffect, Icon, Toasts, plural} from "./ui.js";
import {load, useDb} from "./store.js";
import {useDataInfo, productNow, setNow} from "./data.js";
import {pageTo, keepPageStill, trackSpots, arrived, takeSpot, returnTo} from "./scroll.js";
import {startLook, dressFor} from "./looks.js";
import {AppearanceScreen} from "./screens/appearance.js";
import {SettingsScreen} from "./screens/settings.js";
import {startSync} from "./sync.js";
import {startPhotos} from "./photos.js";
import {startPics} from "./pics.js";
import {startFiles, useFiles} from "./locked.js";
import {startTracker} from "./tracker.js";
import {CardsScreen} from "./screens/cards.js";
import {AddScreen} from "./screens/add.js";
import {CardScreen} from "./screens/card.js";
import {SetsScreen, SetScreen, NewListScreen} from "./screens/sets.js";
import {HuntScreen, useDeals} from "./screens/hunt.js";
import {ShopScreen, SetShopScreen} from "./screens/shop.js";
import {ValueScreen} from "./screens/insights.js";
import {PrintScreen} from "./screens/placeholders.js";

const TABS = [["cards", "Cards"], ["sets", "Sets"], ["shop", "Shop"], ["hunt", "Hunt"], ["value", "Value"]];
const parse = () => {
  const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
  const [page, a, b] = (path || "cards").split("/").map(decodeURIComponent);
  return {page, a, b, q: new URLSearchParams(query || "")};
};
// which tab a screen belongs to
const TAB_OF = {cards: "cards", card: "cards", add: "cards", settings: "cards", appearance: "cards", sets: "sets", set: "sets", "new-list": "sets", print: "sets", shop: "shop", hunt: "hunt", value: "value"};

function useRoute() {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const f = () => { arrived(); setR(parse()); try { sessionStorage.setItem("bsv.nav", "1"); } catch (e) { /* (off) */ } };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  // (a new screen starts at its top; going back (or forward) returns to where you were on it: scroll.js)
  useEffect(() => {
    const y = takeSpot();
    if (y != null) returnTo(y); else pageTo(0);
  }, [r.page, r.a]);
  return r;
}

function Screen({r}) {
  switch (r.page) {
    case "card": return html`<${CardScreen} id=${+r.a} item=${r.q.get("copy")}/>`;
    case "add": return html`<${AddScreen} q=${r.q}/>`;
    case "sets": return html`<${SetsScreen}/>`;
    case "set": return html`<${SetScreen} id=${r.a}/>`;
    case "new-list": return html`<${NewListScreen}/>`;
    case "shop": return r.a ? html`<${SetShopScreen} no=${+r.a}/>` : html`<${ShopScreen}/>`;
    case "hunt": return html`<${HuntScreen}/>`;
    case "value": return html`<${ValueScreen} view=${r.a}/>`;
    case "settings": return html`<${SettingsScreen}/>`;
    case "appearance": return html`<${AppearanceScreen}/>`;
    case "print": return html`<${PrintScreen} id=${r.a}/>`;
    default: return html`<${CardsScreen}/>`;
  }
}
// the set a screen is about: it's dressed in that set's theme (Appearance can turn this off)
function themeFor(r) {
  if ((r.page === "set" || r.page === "print") && /^s\d+$/.test(r.a || "")) return (setNow(+r.a.slice(1)) || {}).theme;
  if (r.page === "shop" && r.a) return (setNow(+r.a) || {}).theme;
  if (r.page === "card") return (productNow(+r.a) || {}).theme;
  return null;
}

// the card pictures on their way in: how far along, out of the way
function FilesNote() {
  const f = useFiles();
  if (f.state !== "getting") return null;
  return html`<div class="files-note" role="status"><span>Getting the card pictures: ${f.done.toLocaleString()} of ${f.of.toLocaleString()}</span><span class="bar"><i style=${"width:" + 100 * f.done / f.of + "%"}></i></span></div>`;
}

function App() {
  const r = useRoute();
  const store = useDb();
  const data = useDataInfo();
  const tab = TAB_OF[r.page] || "cards";
  const deals = useDeals();   // (wants at your price: counted on the Hunt tab)
  const theme = themeFor(r) || null;
  useEffect(() => { dressFor(theme); }, [theme, data.ready]);
  if (!store.loaded) return html`<div class="boot"></div>`;
  return html`<div class="shell">
    <main class="screen" id="main"><${Screen} r=${r}/></main>
    <nav class="tabbar" aria-label="Sections">
      ${TABS.map(([k, label]) => html`<a class="tab" href=${"#/" + k} aria-current=${tab === k ? "page" : null}><${Icon} name=${k}/>${label}${k === "hunt" && deals.length
        ? html`<span class="tab-badge" aria-label=${plural(deals.length, "want") + " at your price"}>${deals.length}</span>` : null}</a>`)}
    </nav>
    <${FilesNote}/>
    <${Toasts}/>
  </div>`;
}

// ---------- start ----------
startPics();
load().then(startPhotos).then(() => { startFiles(); startTracker(); return startSync(); });
// (for checking the app: its storage and data, from the browser's console or a test)
import * as store from "./store.js";
import * as data from "./data.js";
import * as sync from "./sync.js";
import * as photos from "./photos.js";
import * as looks from "./looks.js";
import * as shops from "./shops.js";
import * as pics from "./pics.js";
import * as backup from "./backup.js";
import * as locked from "./locked.js";
import * as tracker from "./tracker.js";
import * as bulk from "./bulk.js";
window.bsv = {store, data, sync, photos, looks, shops, pics, backup, locked, tracker, bulk};
keepPageStill();
trackSpots();
startLook();
render(html`<${App}/>`, document.getElementById("app"));
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(() => {});
