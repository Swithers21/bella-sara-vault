// Settings: how it looks, your files (card pictures, a backup, a collection brought in), sync between devices, and where
// the values and the shops' listings come from.
import {html, useState, useRef, Icon, plural, toast, fmtDate} from "../ui.js";
import {useDb} from "../store.js";
import {useDataInfo} from "../data.js";
import {back} from "../nav.js";
import {readLook, setLook} from "../looks.js";
import {lookName} from "./appearance.js";
import {signIn, turnOff, syncNow, useSync, autoSignIn, setAutoSignIn, turnedDown} from "../sync.js";
import {picCount, dropPictures} from "../pics.js";
import {saveBackup, takeFile} from "../backup.js";

const TEXT = [["smaller", "Smaller"], ["normal", "Normal"], ["larger", "Larger"], ["largest", "Largest"]];
const MODE_NAME = {light: "Light", dark: "Dark"};

// bringing in a file, whichever it is: a button for it, and how it's going
export function useBringIn() {
  const input = useRef(null);
  const [say, setSay] = useState("");
  const [bad, setBad] = useState(false);
  const chosen = async e => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    for (const f of files) {
      setBad(false); setSay("Opening " + f.name + "…");
      try { const done = await takeFile(f, (n, of) => setSay("Adding pictures: " + n.toLocaleString() + " of " + of.toLocaleString())); setSay(done + "."); toast(done); }
      catch (x) { setBad(true); setSay(x && x.message ? x.message : "That file couldn't be opened."); }
    }
  };
  return {
    button: (label, ink) => html`<input ref=${input} type="file" multiple hidden onChange=${chosen} data-bring-in/><button class=${"btn" + (ink ? " btn-ink" : "")} type="button" onClick=${() => input.current.click()}><${Icon} name="down"/>${label}</button>`,
    status: say ? html`<p class="hint" role=${bad ? "alert" : "status"}>${say}</p>` : null
  };
}

export function SettingsScreen() {
  const [look, setL] = useState(readLook);
  const data = useDataInfo();
  useDb();
  const bring = useBringIn(), pics = picCount();
  const text = k => { setLook({text: k}); setL(readLook()); };
  return html`
    <header class="top"><button class="icon-btn back" type="button" onClick=${() => back("cards")} aria-label="Back"><${Icon} name="back"/></button><h1>Settings</h1></header>
    <section class="section-h"><h2>Appearance</h2></section>
    <div class="rows"><a class="row" href="#/appearance"><${Icon} name="palette"/><span><div class="row-title">Themes, colors and wallpaper</div>
      <div class="row-sub">${lookName(look) + " · " + (MODE_NAME[look.theme] || "Matching your phone")}</div></span><${Icon} name="chevron"/></a></div>
    <section class="section-h"><h2>Text size</h2></section>
    <div class="seg" role="group" aria-label="Text size">${TEXT.map(([k, l]) => html`<button type="button" class="chip" aria-pressed=${(look.text || "normal") === k} onClick=${() => text(k)}>${l}</button>`)}</div>

    <section class="section-h"><h2>Your files</h2><span class="hint">${pics ? plural(pics, "card picture").replace(/^\d+/, n => (+n).toLocaleString()) : "No card pictures yet"}</span></section>
    <p class="hint" style="margin-top:0">${pics ? "The card pictures are on this device only. Bring in the picture file once on each device you use."
      : "Bring in “Bella Sara card pictures.bsvpics” to see every card. The pictures stay on this device and work offline."} A collection file or a backup comes in the same way, and never replaces anything newer.</p>
    <div class="btn-row">${bring.button("Bring in a file", !pics)}<button class="btn" type="button" onClick=${saveBackup}><${Icon} name="up"/>Save a backup</button>
      ${pics ? html`<button class="btn btn-quiet" type="button" onClick=${async () => { await dropPictures(); toast("Card pictures removed from this device"); }}>Remove the pictures</button>` : null}</div>
    ${bring.status}
    <${SyncSection}/>
    <section class="section-h"><h2>Values and listings</h2></section>
    <p class="hint" style="margin-top:0">${data.ready ? "Values come from your tracker's eBay prices (" + fmtDate(data.valued) + "): what a card last sold for, else what it's listed at, else an estimate from cards like it. Set your own on any card's page."
      : data.error ? "The card list couldn't load: " + data.error + ". It loads again when you reopen the app online." : "Loading the card list…"}</p>
    <p class="hint">${data.live ? "eBay is connected: what's for sale was last checked " + new Date(data.live).toLocaleString("en-US", {dateStyle: "medium", timeStyle: "short"}) + "."
      : "eBay's live listings aren't connected yet, so the Shop opens eBay at the right search instead. Amazon always works that way."}</p>
    <p class="hint">${data.ready ? data.cards.toLocaleString() + " cards and extras and " + data.products + " products in " + data.sets + " sets. " : ""}Set facts are from collectors' work on the Bella Sara Wiki. This is a private fan-made collection app, not connected with the makers of Bella Sara.</p>`;
}

// sync between your devices: what it's doing, and the buttons
function SyncSection() {
  const st = useSync();
  const when = st.last ? new Date(st.last).toLocaleString("en-US", {dateStyle: "medium", timeStyle: "short"}) : "";
  const auto = autoSignIn(), down = auto && turnedDown();
  const words = {
    off: "Keep the collection the same on every phone and computer that signs in with the same Google account. The app can only see the files it makes in that Drive.",
    syncing: "Syncing…",
    on: "On. Last synced " + when + ". Changes go across a few seconds after you make them, and come in when you open the app." + (auto ? " Google's sign-in lasts an hour; the app renews it by itself." : ""),
    paused: down ? "Paused: Google wants you to sign in again yourself this time. Nothing is lost meanwhile; it catches up."
      : auto ? "Paused: Google's sign-in ran out (it lasts an hour). The app signs back in by itself when you come back to it; or sign in again now. Nothing is lost meanwhile."
      : "Paused: Google's sign-in lasts an hour, so sign in again to carry on. Nothing is lost meanwhile; it catches up.",
    trouble: "Couldn't sync just now (" + (st.error || "no connection") + "). It tries again by itself."
  }[st.state];
  return html`<section class="section-h"><h2>Sync between devices</h2></section>
    <p class="hint" style="margin-top:0" role="status">${words}</p>
    <div class="btn-row" style="margin-top:8px">
      ${st.state === "off" ? html`<button class="btn" type="button" onClick=${() => signIn()}>Turn on sync with Google Drive</button>`
        : st.state === "paused" ? html`<button class="btn btn-ink" type="button" onClick=${() => signIn()}>Sign in again</button>`
        : html`<button class="btn" type="button" disabled=${st.state === "syncing"} onClick=${() => syncNow()}>Sync now</button>`}
      ${st.state !== "off" ? html`<button class="btn btn-quiet" type="button" onClick=${turnOff}>Turn off sync</button>` : null}
    </div>
    ${st.state !== "off" ? html`<label class="check" style="margin-top:12px"><input type="checkbox" checked=${auto} onChange=${e => setAutoSignIn(e.target.checked)}/>
      <span>Sign back in to Google by itself<br/><small class="hint">When the hour-long sign-in runs out: a quick trip to Google and back, with nothing to tap</small></span></label>` : null}`;
}
