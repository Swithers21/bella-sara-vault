// Settings: how it looks, your files (card pictures, a backup, a collection brought in), sync between devices, and where
// the values and the shops' listings come from.
import {html, useState, useRef, Icon, plural, toast, fmtDate} from "../ui.js";
import {useDb, setSetting} from "../store.js";
import {useDataInfo, setNow} from "../data.js";
import {back} from "../nav.js";
import {readLook, setLook} from "../looks.js";
import {lookName} from "./appearance.js";
import {signIn, turnOff, syncNow, useSync, autoSignIn, setAutoSignIn, turnedDown} from "../sync.js";
import {picCount} from "../pics.js";
import {useFiles, unlock, tidyCode, dropFiles, carryOn, haveCode} from "../locked.js";
import {useTracker, check, setFollowing, answer} from "../tracker.js";
import {bulkOn, loose, sendExtras} from "../bulk.js";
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

// typing the code that brings in the pictures and the collection
export function CodeBox({ink}) {
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [bad, setBad] = useState("");
  const go = async e => {
    e.preventDefault();
    if (busy || !code.trim()) return;
    setBusy(true); setBad("");
    try { toast(await unlock(code)); setCode(""); } catch (x) { setBad(x && x.message ? x.message : "That didn't work. Try again."); }
    setBusy(false);
  };
  return html`<form class="code-box" onSubmit=${go}>
    <input class="input" value=${code} aria-label="Your code" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" onInput=${e => { setCode(e.target.value); setBad(""); }} onBlur=${() => setCode(tidyCode(code))}/>
    <button class=${"btn" + (ink ? " btn-ink" : "")} type="submit" disabled=${busy || !code.trim()}>${busy ? "Opening…" : "Unlock"}</button>
    ${bad ? html`<p class="hint" role="alert">${bad}</p>` : null}</form>`;
}

export function SettingsScreen() {
  const [look, setL] = useState(readLook);
  const data = useDataInfo();
  useDb();
  const bring = useBringIn(), pics = picCount(), files = useFiles();
  const text = k => { setLook({text: k}); setL(readLook()); };
  return html`
    <header class="top"><button class="icon-btn back" type="button" onClick=${() => back("cards")} aria-label="Back"><${Icon} name="back"/></button><h1>Settings</h1></header>
    <section class="section-h"><h2>Appearance</h2></section>
    <div class="rows"><a class="row" href="#/appearance"><${Icon} name="palette"/><span><div class="row-title">Themes, colors and wallpaper</div>
      <div class="row-sub">${lookName(look) + " · " + (MODE_NAME[look.theme] || "Matching your phone")}</div></span><${Icon} name="chevron"/></a></div>
    <section class="section-h"><h2>Text size</h2></section>
    <div class="seg" role="group" aria-label="Text size">${TEXT.map(([k, l]) => html`<button type="button" class="chip" aria-pressed=${(look.text || "normal") === k} onClick=${() => text(k)}>${l}</button>`)}</div>

    <section class="section-h"><h2>Your files</h2><span class="hint">${pics ? plural(pics, "card picture").replace(/^\d+/, n => (+n).toLocaleString()) : "No card pictures yet"}</span></section>
    ${files.state === "getting" ? html`<p class="hint" style="margin-top:0">The card pictures are on their way. You can use the app meanwhile.</p>`
      : files.state === "trouble" ? html`<p class="hint" style="margin-top:0" role="alert">The rest of the card pictures didn't come through: ${files.error} <button class="link" type="button" onClick=${() => carryOn()}>Try again</button></p>` : null}
    ${files.code ? html`<p class="hint" style="margin-top:0">Your code is <b class="code-shown">${files.code}</b>. Type it on another phone or computer to bring in the pictures there; with sync on, that happens by itself.</p>`
      : html`<p class="hint" style="margin-top:0">Your code brings in every card picture and your collection.</p><${CodeBox} ink=${!pics}/>`}
    <p class="hint">Everything works offline once it's here. A backup or a picture file can be brought in too, and never replaces anything newer.</p>
    <div class="btn-row">${files.code && !pics && files.state !== "getting" ? html`<button class="btn" type="button" onClick=${() => { unlock(files.code).then(toast, e => toast(e.message)); }}><${Icon} name="image"/>Get the pictures</button>` : null}${bring.button("Bring in a file")}<button class="btn" type="button" onClick=${saveBackup}><${Icon} name="up"/>Save a backup</button>
      ${pics ? html`<button class="btn btn-quiet" type="button" onClick=${async () => { await dropFiles(); toast("Card pictures removed from this device"); }}>Remove the pictures</button>` : null}</div>
    ${bring.status}
    <${SyncSection}/>
    <${TrackerSection}/>
    <${ExtrasSection}/>
    <section class="section-h"><h2>Values and listings</h2></section>
    <p class="hint" style="margin-top:0">${data.ready ? "Values come from your tracker's eBay prices (" + fmtDate(data.valued) + "): what a card last sold for, else what it's listed at, else an estimate from cards like it. Set your own on any card's page."
      : data.error ? "The card list couldn't load: " + data.error + ". It loads again when you reopen the app online." : "Loading the card list…"}</p>
    <p class="hint">${data.live ? "eBay is connected: what's for sale was last checked " + new Date(data.live).toLocaleString("en-US", {dateStyle: "medium", timeStyle: "short"}) + "."
      : "eBay's live listings aren't connected yet, so the Shop opens eBay at the right search instead. Amazon always works that way."}</p>
    <p class="hint">${data.ready ? data.cards.toLocaleString() + " cards and extras and " + data.products + " products in " + data.sets + " sets. " : ""}Set facts are from collectors' work on the Bella Sara Wiki. This is a private fan-made collection app, not connected with the makers of Bella Sara.</p>`;
}

// following the Google Sheet: what it's doing, and what to do when it can't be read
function TrackerSection() {
  const t = useTracker();
  if (!haveCode()) return null;
  const when = t.last ? "Last read " + new Date(t.last).toLocaleString("en-US", {dateStyle: "medium", timeStyle: "short"}) + ". " : "";
  const words = {
    off: "Not followed. The counts in the sheet don't change anything here.",
    none: "Looking for the tracker…", looking: "Reading the tracker…",
    waiting: "It's read once Google Drive has synced.",
    on: when + "Change Have or Qty in the sheet, and it shows here the next time the app opens. Changes made here don't go back to the sheet.",
    ask: "The tracker now has " + plural(t.fewer, "fewer copy", "fewer copies") + " than last time. Take them out here too?",
    offline: when + "No connection just now. It's read again when you're back online.",
    trouble: when + "The tracker couldn't be read just now. It tries again by itself."
  }[t.state];
  return html`<section class="section-h"><h2>Master Set Tracker</h2></section>
    ${t.state === "shut" ? html`<div class="tracker-shut" role="status"><p>The app can't open the sheet yet. It only needs to be allowed to look:</p>
        <ol><li>Open the tracker in Google Sheets and tap <b>Share</b>.</li><li>Under <b>General access</b>, change Restricted to <b>Anyone with the link</b>, and leave it on <b>Viewer</b>.</li><li>Come back here and tap Read it now.</li></ol></div>`
      : html`<p class="hint" style="margin-top:0" role="status">${words}</p>`}
    <div class="btn-row" style="margin-top:8px">
      ${t.state === "ask" ? html`<button class="btn btn-ink" type="button" onClick=${() => answer(true)}>Take them out</button><button class="btn" type="button" onClick=${() => answer(false)}>Keep them</button>`
        : t.state === "off" ? html`<button class="btn" type="button" onClick=${() => setFollowing(true)}>Follow the tracker</button>`
        : html`<button class=${"btn" + (t.state === "shut" ? " btn-ink" : "")} type="button" disabled=${t.state === "looking"} onClick=${() => check(true)}>Read it now</button>
          ${t.link ? html`<a class="btn" href=${t.link} target="_blank" rel="noopener"><${Icon} name="link"/>Open the sheet</a>` : null}
          <button class="btn btn-quiet" type="button" onClick=${() => setFollowing(false)}>Stop following</button>`}</div>
    ${t.state === "on" && t.odd.length ? html`<p class="hint">${plural(t.odd.length, "row")} in the sheet ${t.odd.length === 1 ? "doesn't" : "don't"} match a card here, so ${t.odd.length === 1 ? "it's" : "they're"} left out: ${t.odd.slice(0, 5).map(x => (setNow(x[0]) || {}).name + " " + x[1]).join(", ")}${t.odd.length > 5 ? " and more" : ""}.</p>` : null}`;
}
// extras to Bulk by themselves, or not
function ExtrasSection() {
  const on = bulkOn(), n = on ? loose() : 0;
  return html`<section class="section-h"><h2>Extra copies</h2></section>
    <div class="seg" role="group" aria-label="Extra copies"><button type="button" class="chip" aria-pressed=${on} onClick=${() => setSetting("bulk", "on")}>Go to Bulk</button>
      <button type="button" class="chip" aria-pressed=${!on} onClick=${() => setSetting("bulk", "off")}>Stay where I add them</button></div>
    <p class="hint">${on ? "One of each card stays in its place, and any more go to Bulk by themselves. A copy you move somewhere else stays there." : "Every copy goes where you say when you add it."}</p>
    ${n ? html`<div class="btn-row" style="margin-top:8px"><button class="btn" type="button" onClick=${() => { const got = sendExtras(); toast("Moved " + plural(got.n, "extra copy", "extra copies") + " to Bulk", got.undo); }}>Move ${plural(n, "extra copy", "extra copies")} to Bulk</button></div>` : null}`;
}

// sync between your devices: what it's doing, and the buttons
function SyncSection() {
  const st = useSync();
  const when = st.last ? new Date(st.last).toLocaleString("en-US", {dateStyle: "medium", timeStyle: "short"}) : "";
  const auto = autoSignIn(), down = auto && turnedDown();
  const words = {
    off: "Sign in with the Google account whose Drive should keep this collection, and use the same one on each of your devices. The app can only see the files it makes there.",
    syncing: "Syncing…",
    on: (st.who ? "Kept in " + st.who + "'s Google Drive." : "On.") + " Last synced " + when + ". Changes go across a few seconds after you make them, and come in when you open the app." + (auto ? " Google's sign-in lasts an hour; the app renews it by itself." : ""),
    paused: down ? "Paused: Google wants you to sign in again yourself this time. Nothing is lost meanwhile; it catches up."
      : auto ? "Paused: Google's sign-in ran out (it lasts an hour). The app signs back in by itself when you come back to it; or sign in again now. Nothing is lost meanwhile."
      : "Paused: Google's sign-in lasts an hour, so sign in again to carry on. Nothing is lost meanwhile; it catches up.",
    trouble: "Couldn't sync just now (" + (st.error || "no connection") + "). It tries again by itself."
  }[st.state];
  return html`<section class="section-h"><h2>Google Drive</h2></section>
    <p class="hint" style="margin-top:0" role="status">${words}</p>
    <div class="btn-row" style="margin-top:8px">
      ${st.state === "off" ? html`<button class="btn" type="button" onClick=${() => signIn()}>Sign in with Google</button>`
        : st.state === "paused" ? html`<button class="btn btn-ink" type="button" onClick=${() => signIn()}>Sign in again</button>`
        : html`<button class="btn" type="button" disabled=${st.state === "syncing"} onClick=${() => syncNow()}>Sync now</button>`}
      ${st.state !== "off" ? html`<button class="btn btn-quiet" type="button" disabled=${st.state === "syncing"} onClick=${() => signIn(true)}>Use a different account</button>
        <button class="btn btn-quiet" type="button" onClick=${turnOff}>Sign out</button>` : null}
    </div>
    ${st.state !== "off" ? html`<label class="check" style="margin-top:12px"><input type="checkbox" checked=${auto} onChange=${e => setAutoSignIn(e.target.checked)}/>
      <span>Sign back in to Google by itself<br/><small class="hint">When the hour-long sign-in runs out: a quick trip to Google and back, with nothing to tap</small></span></label>` : null}`;
}
