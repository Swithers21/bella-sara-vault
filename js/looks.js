// The app's look on this device: light or dark, a theme (one for each Bella Sara set, or your own), its pattern, and your
// own wallpaper. Kept on this device only (localStorage "bsv.look"; the picture in this device's own IndexedDB
// "bsv-device", never synced). "Send to my other devices" puts a copy of a look in your settings (its picture with your
// photos, through Google Drive) for your other devices to apply.
//
// Each theme's colors are worked out here from a few numbers (a hue, how strongly it's tinted, an accent), in OKLCH,
// then nudged until every text color reads clearly on its surfaces (WCAG AA or better), in light and in dark: the app's
// own color variables (app.css) take them. The cards' pictures are never touched.

// ---------- color ----------
const toLin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toGam = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function labToLin(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const hex = rgb => "#" + rgb.map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
// a color from OKLCH (lightness 0-1, chroma, hue in degrees); its chroma eased off until it fits the screen's colors
export function oklch(L, C, h) {
  let c = Math.max(0, C);
  for (let i = 0; i < 40; i++) {
    const r = h * Math.PI / 180, lin = labToLin(L, c * Math.cos(r), c * Math.sin(r));
    if (lin.every(v => v >= -0.0005 && v <= 1.0005)) return hex(lin.map(v => toGam(clamp(v, 0, 1))));
    c *= 0.88;
  }
  return hex(labToLin(L, 0, 0).map(v => toGam(clamp(v, 0, 1))));
}
const rgbOf = h => [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16) / 255);
// a color's OKLCH: [lightness, chroma, hue]
export function toOklch(h) {
  const [r, g, b] = rgbOf(h).map(toLin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
const lum = h => { const [r, g, b] = rgbOf(h).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// how well one color reads on another (1 to 21; 4.5 is WCAG AA for text)
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// ---------- themes ----------
// One for each Bella Sara set, matched to the colors and border of its cards (original colors and drawings: no card art
// or logos). {id, name, family, hue, tint (how strongly the surfaces take the hue), light (how light the background is),
// accentHue, accentChroma, pattern, backdrop, second (a hue for the pattern's own color)}
const T = (id, name, hue, tint, light, accentHue, accentChroma, pattern, second, backdrop) =>
  ({id, name, family: "Sets", hue, tint, light, accentHue, accentChroma, pattern, second, backdrop: backdrop || ""});

export const THEMES = [
  T("first", "First Series", 230, 0.35, 0.86, 255, 0.05, "stars", null, "silver"),
  T("second", "Second Series", 100, 2.1, 0.86, 92, 0.1, "stars", null, "gold"),
  T("northern", "Northern Lights", 228, 2, 0.89, 240, 0.12, "loops", 240, "aurora"),
  T("ancient", "Ancient Lights", 18, 2.1, 0.88, 20, 0.15, "meander", 20, ""),
  T("mythology", "Mythology", 8, 2, 0.9, 355, 0.16, "laurel", 130, "glitter"),
  T("native", "Native Lights", 318, 2.1, 0.88, 312, 0.15, "feathers", 350, ""),
  T("friends", "Magical Friends", 285, 2.3, 0.86, 280, 0.15, "ribbons", 20, ""),
  T("baby", "Baby Bella", 140, 2.2, 0.88, 142, 0.13, "apples", 25, ""),
  T("treasures", "Treasures", 222, 2.2, 0.89, 235, 0.12, "crystals", 310, "crystal"),
  T("royalty", "Royalty", 85, 2.4, 0.91, 0, 0.16, "crowns", 0, ""),
  T("ball", "Bella's Ball", 312, 1.6, 0.9, 305, 0.17, "masks", 300, ""),
  T("sunflowers", "Sunflowers", 104, 3, 0.94, 60, 0.13, "sunflowers", 65, ""),
  T("moonfairies", "Moonfairies", 205, 2.3, 0.89, 300, 0.16, "moons", 300, "night"),
  T("starlights", "Starlights", 250, 1.8, 0.89, 255, 0.15, "shooting", 85, "aurora"),
  T("spring", "Spring Carnival", 128, 2.4, 0.91, 190, 0.1, "bubbles", 200, ""),
  T("summer", "Summer Camp", 82, 3, 0.91, 45, 0.15, "butterflies", 40, ""),
  T("winter", "Winter Festival", 235, 1, 0.95, 345, 0.18, "snow", 235, ""),
  T("best", "The Best of Bella Sara", 300, 1.9, 0.87, 295, 0.13, "planets", 280, "silver"),
  T("chibis", "Magical Chibis", 125, 2.7, 0.91, 0, 0.19, "hearts", 0, ""),
  T("herds", "Herds from North of North", 88, 2, 0.92, 70, 0.1, "diamonds", 245, ""),
  T("foals", "Foals", 140, 0.6, 0.965, 145, 0.12, "scrolls", 350, ""),
];
export const DEFAULT_THEME = "treasures";
export const PATTERNS = [["", "None"], ["stars", "Stars"], ["horseshoes", "Horseshoes"], ["loops", "Looped squares"], ["meander", "Greek key"], ["laurel", "Laurel"], ["feathers", "Beads and feathers"],
  ["ribbons", "Ribbons"], ["apples", "Apples"], ["crystals", "Crystals"], ["crowns", "Crowns"], ["masks", "Masks"], ["sunflowers", "Sunflowers"], ["moons", "Moons"], ["shooting", "Shooting stars"],
  ["bubbles", "Bubbles"], ["butterflies", "Butterflies"], ["snow", "Snowflakes"], ["planets", "Planets"], ["hearts", "Hearts"], ["diamonds", "Diamonds"], ["scrolls", "Scrolls and flowers"]];

// the colors for a theme in light or dark: the app's color variables, each text color nudged until it reads
const FIXED = {gain: ["#0D7A44", "#3DD68C"], loss: ["#C2202E", "#FF6B6B"]};
export function palette(spec, dark) {
  const h = spec.hue || 0, t = spec.tint == null ? 1 : spec.tint, ah = spec.accentHue == null ? h : spec.accentHue, ac = spec.accentChroma == null ? 0.14 : spec.accentChroma;
  const c = (L, k, hh) => oklch(L, k * t, hh == null ? h : hh);
  const L0 = spec.light == null ? 0.915 : spec.light;
  const p = dark ? {acrylic: c(0.19, 0.016), case: c(0.245, 0.018), case2: c(0.285, 0.02), hair: c(0.355, 0.02), sleeve: c(0.315, 0.02)}
    : {acrylic: c(L0, 0.024), case: c(0.985, 0.006), case2: c(0.952, 0.012), hair: c(Math.min(0.87, L0 - 0.04), 0.022), sleeve: c(Math.min(0.89, L0), 0.022)};
  // (text: darker on light, lighter on dark, until it reads on the surfaces and the pressed ones)
  const fit = (L, k, min, hh, kk) => {
    let col = oklch(L, kk == null ? k * t : kk, hh == null ? h : hh);
    for (let i = 0; i < 80 && (contrast(col, p.case) < min || contrast(col, p.case2) < min - 0.4 || contrast(col, p.acrylic) < min - 0.3); i++) {
      L = clamp(L + (dark ? 0.01 : -0.01), 0, 1);
      col = oklch(L, kk == null ? k * t : kk, hh == null ? h : hh);
    }
    return col;
  };
  p.ink = fit(dark ? 0.95 : 0.25, dark ? 0.012 : 0.05, 11);
  p.ink2 = fit(dark ? 0.8 : 0.44, dark ? 0.022 : 0.04, 6.2);
  p.ink3 = fit(dark ? 0.72 : 0.52, dark ? 0.024 : 0.035, 4.8);
  p.onInk = dark ? p.acrylic : p.case;
  // (the accent: the tab you're on, progress, the focus ring: reads like text on the surfaces)
  p.accent = fit(dark ? 0.78 : 0.52, 0, 4.8, ah, ac);
  p.onAccent = contrast("#FFFFFF", p.accent) >= contrast("#14161B", p.accent) ? "#FFFFFF" : "#14161B";
  for (const k of ["gain", "loss"]) {
    const [L, C, hh] = toOklch(FIXED[k][dark ? 1 : 0]);
    p[k] = fit(L, 0, 4.8, hh, C);
  }
  p.focus = p.accent;
  return p;
}

// ---------- patterns: original, drawn here; in the theme's ink, faint ----------
const svg = (w, hgt, body) => "url(\"data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='" + w + "' height='" + hgt + "'>" + body + "</svg>") + "\")";
const spark = (x, y, r) => { let d = ""; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, k = i % 2 ? r * 0.34 : i % 4 ? r * 0.62 : r; d += (i ? "L" : "M") + (x + k * Math.cos(a)).toFixed(1) + " " + (y + k * Math.sin(a)).toFixed(1); } return d + "Z"; };
const at = (x, y, s, r, body) => "<g transform='translate(" + x + " " + y + ") rotate(" + r + ") scale(" + s + ")'>" + body + "</g>";
// the drawings, each round 0,0 and about 20 across. st: lines, fl: filled, s2 and f2: the same in the theme's second color
const DRAW = {
  horseshoe: k => "<path " + k.st + " stroke-width='3' d='M-6 9C-13-1-9-10 0-10S13-1 6 9M-8.6 9h4.6M4 9h4.6'/>",
  loop: k => "<g " + k.s2 + "><path d='M-4.5-4.5h9v9h-9z'/><circle cx='-7.2' cy='-7.2' r='2.8'/><circle cx='7.2' cy='-7.2' r='2.8'/><circle cx='-7.2' cy='7.2' r='2.8'/><circle cx='7.2' cy='7.2' r='2.8'/></g>",
  leaf: k => "<path " + k.f2 + " d='M0-7Q5-1 0 7Q-5-1 0-7Z'/>",
  feather: k => "<path " + k.fl + " d='M0-12Q7-3 1 9L0 13L-1 9Q-7-3 0-12Z'/><path " + k.st + " d='M0-8V15'/>",
  apple: k => "<path " + k.f2 + " d='M0-4C3-8 10-7 9 1C8 7 4 10 0 8C-4 10-8 7-9 1C-10-7-3-8 0-4Z'/><path " + k.st + " d='M0-4Q0-8 3-10'/><path " + k.fl + " d='M2-7Q7-12 9-8Q6-5 2-7Z'/>",
  crystal: k => "<path " + k.s2 + " d='M0-12L6-4L3 10H-3L-6-4ZM-6-4H6M0-12L-2-4L-1 10M0-12L2-4L1 10'/>",
  crown: k => "<path " + k.f2 + " d='M-10 7L-12-5L-5 0L0-9L5 0L12-5L10 7Z'/><path " + k.f2 + " d='M-10 9H10V11H-10Z'/>",
  mask: k => "<path " + k.f2 + " fill-rule='evenodd' d='M-13-4Q-6-8 0-4Q6-8 13-4Q13 6 5 6Q1 6 0 2Q-1 6-5 6Q-13 6-13-4ZM-9-1Q-6-4-3 0Q-6 3-9-1ZM9-1Q6-4 3 0Q6 3 9-1Z'/><path " + k.st + " d='M10-6Q14-14 19-15M8-7Q10-14 13-18'/>",
  sunflower: k => Array.from({length: 12}, (_, i) => "<path " + k.f2 + " transform='rotate(" + i * 30 + ")' d='M0-4.5Q3-9 0-13Q-3-9 0-4.5Z'/>").join("") + "<circle " + k.fl + " r='4.4'/>",
  moon: k => "<path " + k.f2 + " d='M4-10A10.5 10.5 0 1 0 4 10A8.5 8.5 0 1 1 4-10Z'/>",
  comet: k => "<path " + k.f2 + " d='" + spark(6, -4, 6) + "'/><path " + k.st + " stroke-linecap='round' d='M1 0Q-7 4-14 11M-1-3Q-9-1-16 5M4 3Q-1 8-5 14'/>",
  butterfly: k => "<path " + k.f2 + " d='M0-2C-3-11-14-11-11-2C-10 1-4 2 0 1C4 2 10 1 11-2C14-11 3-11 0-2Z'/><path " + k.f2 + " d='M0 2C-3 3-8 3-7 8C-5 12-1 8 0 3C1 8 5 12 7 8C8 3 3 3 0 2Z'/><path " + k.st + " d='M0-3Q-1-8-4-10M0-3Q1-8 4-10'/>",
  flake: k => "<g " + k.s2 + ">" + [0, 60, 120].map(r => "<path transform='rotate(" + r + ")' d='M0-11V11M-3-9L0-6L3-9M-3 9L0 6L3 9'/>").join("") + "</g>",
  planet: k => "<circle " + k.f2 + " r='5.5'/><ellipse " + k.st + " rx='11' ry='3.4' transform='rotate(-18)'/>",
  heart: k => "<path " + k.f2 + " d='M0 9C-14-1-8-11 0-4C8-11 14-1 0 9Z'/>",
  diamond: k => "<path " + k.s2 + " d='M0-11L7 0L0 11L-7 0ZM-7 0H7M0-11L-3 0L0 11L3 0Z'/>",
  scroll: k => "<path " + k.st + " stroke-linecap='round' d='M-12 6Q-12-8 0-6Q7-4 4 2Q0 6-3 1Q-3-2 0-2'/>",
  flower: k => [0, 72, 144, 216, 288].map(r => "<circle " + k.f2 + " cy='-4.4' r='3.1' transform='rotate(" + r + ")'/>").join("") + "<circle " + k.fl + " r='2'/>",
};
export function patternOf(name, ink, alpha, second) {
  const c2 = second || ink, a2 = second ? Math.min(0.5, alpha * 2.1) : alpha;
  const k = {st: "fill='none' stroke='" + ink + "' stroke-opacity='" + alpha * 1.3 + "' stroke-width='1.2'", fl: "fill='" + ink + "' fill-opacity='" + alpha * 1.3 + "'",
    s2: "fill='none' stroke='" + c2 + "' stroke-opacity='" + a2 * 1.2 + "' stroke-width='1.2'", f2: "fill='" + c2 + "' fill-opacity='" + a2 + "'"};
  // (drawings scattered over a square tile: [drawing, x, y, size, turn])
  const scatter = (w, l) => svg(w, w, l.map(([d, x, y, z, r]) => at(x, y, z, r, DRAW[d](k))).join(""));
  const dots = (w, l) => l.map(([x, y, r]) => "<path " + k.fl + " d='" + spark(x, y, r) + "'/>").join("");
  switch (name) {
    // (white stars in a row, as along the First and Second Series' borders)
    case "stars": return svg(92, 92, "<g fill='" + (second || "#FFFFFF") + "' fill-opacity='" + Math.min(0.95, alpha * 9) + "'>" + [[14, 14, 7], [60, 37, 5], [23, 62, 5], [77, 82, 7]].map(([x, y, r]) => "<path d='" + spark(x, y, r) + "'/>").join("") + "</g>");
    case "horseshoes": return scatter(120, [["horseshoe", 28, 30, 0.95, -14], ["horseshoe", 90, 84, 1.15, 12]]);
    case "loops": return scatter(96, [["loop", 24, 24, 1, 0], ["loop", 72, 72, 1, 0]]);
    case "meander": return svg(44, 88, "<path " + k.s2 + " d='M0 32H36V4H10V22H24V14H18M36 32H44'/>");
    case "laurel": return svg(120, 120, at(60, 30, 1, 0, [-40, -24, -8, 8, 24, 40].map((x, i) => at(x, i % 2 ? 6 : -6, 0.95, i % 2 ? 125 : 55, DRAW.leaf(k))).join("") + "<path " + k.s2 + " d='M-60 0H60'/>"));
    case "feathers": return svg(130, 130, "<path " + k.st + " d='M0 18Q32 34 65 18T130 18'/>" + [[14, 23], [30, 26.5], [48, 24], [82, 13], [98, 10.5], [116, 13]].map(([x, y], i) => "<circle " + (i % 2 ? k.f2 : k.fl) + " cx='" + x + "' cy='" + y + "' r='3.6'/>").join("") + at(39, 66, 1.35, 10, DRAW.feather(k)) + at(102, 58, 1.1, -12, DRAW.feather(k)));
    case "ribbons": return svg(140, 140, "<path fill='none' stroke='" + c2 + "' stroke-opacity='" + a2 + "' stroke-width='5' stroke-linecap='round' d='M22-10Q42 25 22 60T22 130M22 130Q42 160 22 195'/>" + dots(140, [[84, 28, 6], [112, 84, 8], [66, 108, 5]]));
    case "apples": return scatter(130, [["apple", 28, 30, 1, -8], ["apple", 96, 92, 0.85, 14], ["leaf", 92, 26, 1, 40], ["leaf", 30, 98, 1, -50]]);
    case "crystals": return scatter(140, [["crystal", 26, 34, 1.15, -14], ["crystal", 46, 40, 0.8, 16], ["crystal", 104, 98, 1.25, 8], ["crystal", 84, 108, 0.75, -22]]);
    case "crowns": return scatter(130, [["crown", 32, 32, 1, -6], ["crown", 97, 97, 0.85, 8], ["diamond", 97, 30, 0.6, 0], ["diamond", 32, 97, 0.6, 0]]);
    case "masks": return scatter(150, [["mask", 38, 40, 1.15, -10], ["mask", 110, 112, 0.95, 12], ["diamond", 112, 38, 0.6, 0], ["diamond", 40, 114, 0.6, 0]]);
    case "sunflowers": return scatter(150, [["sunflower", 36, 38, 1.35, 0], ["sunflower", 112, 106, 1, 12], ["leaf", 100, 34, 1.3, 55], ["leaf", 46, 112, 1.3, -40]]);
    case "moons": return svg(140, 140, at(34, 36, 1.2, -20, DRAW.moon(k)) + at(104, 100, 0.85, 14, DRAW.moon(k)) + dots(140, [[96, 28, 6], [58, 66, 4], [28, 104, 7], [122, 58, 4]]));
    case "shooting": return svg(150, 150, at(48, 38, 1.3, 0, DRAW.comet(k)) + at(118, 108, 1, 0, DRAW.comet(k)) + dots(150, [[118, 26, 5], [28, 104, 6], [70, 126, 4]]));
    case "bubbles": return svg(150, 150, [[30, 34, 15], [58, 62, 7], [112, 30, 9], [104, 104, 18], [38, 116, 10], [74, 132, 5], [134, 72, 6]].map(([x, y, r], i) => "<circle " + (i % 2 ? k.st : k.s2) + " cx='" + x + "' cy='" + y + "' r='" + r + "'/><path " + (i % 2 ? k.st : k.s2) + " d='M" + (x - r * 0.55).toFixed(1) + " " + (y - r * 0.1).toFixed(1) + "Q" + (x - r * 0.5).toFixed(1) + " " + (y - r * 0.55).toFixed(1) + " " + x + " " + (y - r * 0.6).toFixed(1) + "'/>").join(""));
    case "butterflies": return scatter(150, [["butterfly", 34, 38, 1.2, -18], ["butterfly", 108, 104, 1, 22], ["butterfly", 112, 34, 0.7, 10], ["butterfly", 40, 114, 0.7, -8]]);
    case "snow": return scatter(140, [["flake", 32, 34, 1.15, 0], ["flake", 102, 100, 0.9, 15], ["flake", 100, 30, 0.6, 10], ["flake", 36, 106, 0.6, 0]]);
    case "planets": return svg(150, 150, at(38, 40, 1.25, 0, DRAW.planet(k)) + at(112, 108, 0.95, 24, DRAW.planet(k)) + dots(150, [[108, 32, 6], [40, 108, 5], [76, 74, 4]]));
    case "hearts": return scatter(130, [["heart", 32, 34, 1, -12], ["heart", 98, 96, 0.85, 14], ["heart", 96, 30, 0.5, 8], ["heart", 34, 98, 0.5, -8]]);
    case "diamonds": return scatter(110, [["diamond", 28, 28, 1, 0], ["diamond", 82, 82, 1, 0], ["diamond", 82, 28, 0.5, 0], ["diamond", 28, 82, 0.5, 0]]);
    case "scrolls": return scatter(150, [["scroll", 40, 40, 1.5, 0], ["scroll", 110, 112, 1.5, 180], ["flower", 110, 38, 1.1, 0], ["flower", 40, 112, 0.9, 20]]);
    default: return "";
  }
}
// a theme's backdrop behind everything: soft light over its color
function backdropOf(name, dark, p) {
  const a = dark ? 0.16 : 0.3;
  switch (name) {
    case "silver": return "linear-gradient(120deg,rgba(255,255,255," + a + "),rgba(120,128,140," + a * 0.5 + ") 35%,rgba(255,255,255," + a * 1.1 + ") 55%,rgba(130,138,150," + a * 0.5 + ") 80%,rgba(255,255,255," + a + "))";
    case "gold": return "linear-gradient(120deg,rgba(150,122,40," + a * 0.7 + "),rgba(242,220,140," + a + ") 38%,rgba(255,246,206," + a * 0.8 + ") 52%,rgba(214,182,92," + a * 0.9 + ") 72%,rgba(150,122,40," + a * 0.6 + "))";
    case "aurora": return "linear-gradient(170deg,rgba(120,240,200," + a + "),rgba(120,190,255,0) 34%,rgba(190,150,255," + a * 0.8 + ") 62%,rgba(120,220,255,0) 85%)";
    case "glitter": return "radial-gradient(circle at 20% 12%,rgba(255,255,255," + a + "),transparent 38%),radial-gradient(circle at 85% 70%,rgba(255,226,170," + a + "),transparent 45%)";
    case "crystal": return "linear-gradient(0deg,rgba(205,160,255," + a + "),rgba(150,240,210," + a * 0.5 + ") 14%,rgba(255,255,255,0) 32%),radial-gradient(circle at 80% 0%,rgba(255,240,180," + a + "),transparent 40%)";
    case "night": return "radial-gradient(circle at 78% 6%,rgba(255,255,255," + a * 1.2 + "),transparent 34%),linear-gradient(200deg,rgba(170,140,255," + a + "),transparent 55%)";
    default: return "";
  }
}

// ---------- a drawn card's face, in its set's colors ----------
const faces = new Map();
export function faceOf(theme) {
  const k = theme || "";
  if (!faces.has(k)) {
    const spec = THEMES.find(t => t.id === theme) || {hue: 260, tint: 0.4, light: 0.9, accentHue: 260, accentChroma: 0.04, pattern: "horseshoes"};
    const p = palette(spec, false), edge = oklch(Math.min(0.8, (spec.light || 0.9) - 0.12), Math.min(0.13, 0.045 * spec.tint), spec.hue);
    const pat = patternOf(spec.pattern, p.accent, 0.3, spec.second == null ? p.accent : oklch(0.6, 0.14, spec.second));
    faces.set(k, {style: "--f-bg:" + p.acrylic + ";--f-edge:" + edge + ";--f-in:" + p.case + ";--f-ink:" + p.ink + ";--f-acc:" + p.accent + ";--f-pat:" + pat, spec, p});
  }
  return faces.get(k);
}

// ---------- this device's look ----------
const LOOK_KEY = "bsv.look", CSS_KEY = "bsv.lookCss";
export function readLook() { try { return JSON.parse(localStorage.getItem(LOOK_KEY) || "null") || {scheme: DEFAULT_THEME}; } catch (e) { return {scheme: DEFAULT_THEME}; } }
const keepLook = l => { try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); } catch (e) { /* (storage off: for this visit) */ } };
// a theme by its id: a built-in one, or one of yours
export const themeOf = (id, look) => THEMES.find(t => t.id === id) || ((look || readLook()).mine || []).find(t => t.id === id) || null;
// the pattern's own color
const secondOf = (spec, dark) => spec.second == null ? null : oklch(dark ? 0.78 : 0.58, 0.14, spec.second);
const VARS = {acrylic: "acrylic", case: "case", case2: "case-2", hair: "hair", ink: "ink", ink2: "ink-2", ink3: "ink-3", onInk: "on-ink", gain: "gain", loss: "loss", sleeve: "sleeve",
  focus: "focus", accent: "accent", onAccent: "on-accent"};
function block(spec, dark, pattern) {
  const p = palette(spec, dark);
  const v = Object.entries(VARS).map(([k, n]) => "--" + n + ":" + p[k]);
  v.push("--need:" + p.loss);
  const pat = pattern && spec.pattern ? patternOf(spec.pattern, p.ink, dark ? 0.1 : 0.085, secondOf(spec, dark)) : "";
  const back = spec.backdrop ? backdropOf(spec.backdrop, dark, p) : "";
  v.push("--pattern:" + ([pat, back].filter(Boolean).join(",") || "none"));
  return v.join(";");
}
const modes = (light, dark) => ":root{" + light + "}:root[data-theme=\"dark\"]{" + dark + "}@media (prefers-color-scheme:dark){:root:not([data-theme=\"light\"]){" + dark + "}}";
// the theme's style: its light colors, its dark ones (chosen, or the phone's); then the bars'
export function lookCss(look) {
  const spec = themeOf(look.scheme, look), pattern = look.pattern !== false;
  return (spec ? modes(block(spec, false, pattern), block(spec, true, pattern)) : "") + barsCss(look);
}
// a color for the bars, nudged lighter or darker until white or near-black words read on it (4.5:1): {bar, on}
export function readableBar(hex) {
  let [L, C, h] = toOklch(hex), bar = String(hex).toUpperCase();
  const pick = b => contrast("#FFFFFF", b) >= contrast("#14161B", b) ? "#FFFFFF" : "#14161B";
  let on = pick(bar);
  for (let i = 0; i < 80 && contrast(on, bar) < 4.5; i++) { L = clamp(L + (on === "#FFFFFF" ? -0.01 : 0.01), 0, 1); bar = oklch(L, C, h); on = pick(bar); }
  return {bar, on};
}
// the bars' colors: nothing for the theme's own; the theme's accent (light and dark); or yours
function barVars(bar, on) {
  return "--bar-top:" + bar + ";--bar-bottom:" + bar + ";--on-bar-top:" + on + ";--on-bar-bottom:color-mix(in srgb," + on + " 76%," + bar + ");--bar-active:" + on +
    ";--bar-edge:color-mix(in srgb," + on + " 18%," + bar + ")";
}
const CLASSIC_ACCENT = [{accent: "#1A1D24", onAccent: "#F8F9FB"}, {accent: "#EDEFF3", onAccent: "#1B1E24"}];
export function barColors(look, dark) {
  const b = look.bars || {}, spec = themeOf(look.scheme, look);
  if (!b.color || b.color === "theme") return null;
  if (b.color === "accent") { const p = spec ? palette(spec, dark) : CLASSIC_ACCENT[dark ? 1 : 0]; return {bar: p.accent, on: p.onAccent}; }
  return readableBar(b.color);
}
function barsCss(look) {
  const l = barColors(look, false), d = barColors(look, true);
  return l ? modes(barVars(l.bar, l.on), barVars(d.bar, d.on)) : "";
}
// the colors a swatch shows: the theme's, in the mode you're seeing
export const swatchOf = (spec, dark) => { const p = palette(spec, dark); return Object.assign(p, {pattern: [spec.pattern ? patternOf(spec.pattern, p.ink, dark ? 0.16 : 0.14, secondOf(spec, dark)) : "", spec.backdrop ? backdropOf(spec.backdrop, dark, p) : ""].filter(Boolean).join(",") || "none"}); };
export const darkNow = () => { const d = document.documentElement.dataset.theme; return d === "dark" || (d !== "light" && matchMedia("(prefers-color-scheme: dark)").matches); };

// puts the look on the page: light or dark, text size, the theme's colors and pattern, the picture behind
// dressed: the theme of the set whose page is open (its own colors while you're on it; Appearance can turn this off)
let dressed = null;
export function dressFor(theme) {
  const next = theme && themeOf(theme) && readLook().dress !== false ? theme : null;
  if (next === dressed) return;
  dressed = next;
  applyLook();
}
export function applyLook(look) {
  look = look || readLook();
  if (dressed && look.dress !== false) look = Object.assign({}, look, {scheme: dressed});
  const d = document.documentElement;
  if (look.theme === "light" || look.theme === "dark") d.dataset.theme = look.theme; else delete d.dataset.theme;
  if (look.text && look.text !== "normal") d.dataset.text = look.text; else delete d.dataset.text;
  if (look.bars && look.bars.style === "solid") d.dataset.bars = "solid"; else delete d.dataset.bars;
  const css = lookCss(look);
  let st = document.getElementById("bsv-look");
  if (!st) { st = document.createElement("style"); st.id = "bsv-look"; document.head.appendChild(st); }
  st.textContent = css;
  if (!dressed) try { if (css) localStorage.setItem(CSS_KEY, css); else localStorage.removeItem(CSS_KEY); } catch (e) { /* (off) */ }
  // (the phone's bar at the top, in the theme's color)
  const spec = themeOf(look.scheme, look);
  const metas = document.querySelectorAll("meta[name=theme-color]");
  const bl = barColors(look, false), bd = barColors(look, true);
  if (metas.length === 2) { metas[0].content = bl ? bl.bar : spec ? palette(spec, false).acrylic : "#E4E7EC"; metas[1].content = bd ? bd.bar : spec ? palette(spec, true).acrylic : "#1B1E24"; }
  showPicture(look);
}
export function setLook(changes) {
  const look = Object.assign(readLook(), changes);
  keepLook(look);
  applyLook(look);
  return look;
}

// ---------- your own background picture: this device only ----------
let ddb = null, bgUrl = null, bgV = null;
function openDevice() {
  if (ddb) return Promise.resolve(ddb);
  return new Promise(res => {
    try {
      const r = indexedDB.open("bsv-device", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv", {keyPath: "id"});
      r.onsuccess = () => { ddb = r.result; res(ddb); };
      r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
}
const kv = async (mode, f) => { const x = await openDevice(); if (!x) return null; return new Promise(res => { try { const q = f(x.transaction("kv", mode).objectStore("kv")); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } }); };
export const pictureNow = () => bgUrl;
// the picture, as kept: {id: "bg", v, blob}
export const pictureKept = () => kv("readonly", s => s.get("bg"));
export async function keepPicture(blob) {
  const v = Date.now().toString(36);
  await kv("readwrite", s => s.put({id: "bg", v, blob}));
  if (bgUrl) URL.revokeObjectURL(bgUrl);
  bgUrl = URL.createObjectURL(blob); bgV = v;
  return v;
}
export async function dropPicture() { await kv("readwrite", s => s.delete("bg")); if (bgUrl) URL.revokeObjectURL(bgUrl); bgUrl = null; bgV = null; }
export async function startLook() {
  const look = readLook();
  if (look.bg && look.bg.on) {
    const kept = await pictureKept();
    if (kept && kept.blob) { bgUrl = URL.createObjectURL(kept.blob); bgV = kept.v; }
  }
  applyLook(look);
}
function showPicture(look) {
  const d = document.documentElement, bg = look.bg || {};
  let el = document.querySelector(".look-bg");
  if (!(bg.on && bgUrl)) { delete d.dataset.bg; if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.className = "look-bg"; el.setAttribute("aria-hidden", "true"); document.body.prepend(el); }
  d.dataset.bg = "picture";
  el.style.backgroundImage = "url(\"" + bgUrl + "\")";
  el.style.backgroundPosition = clamp(bg.x == null ? 50 : +bg.x, 0, 100) + "% " + clamp(bg.y == null ? 50 : +bg.y, 0, 100) + "%";
  d.style.setProperty("--bg-dim", String(clamp(bg.dim == null ? 0.55 : +bg.dim, 0, 0.9)));
  d.style.setProperty("--bg-blur", clamp(+bg.blur || 0, 0, 24) + "px");
  void bgV;
}
// a picture made ready: turned the right way, no bigger than 2400 pixels across (plenty for any screen), as a JPEG
export async function readyPicture(file) {
  const img = await new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("not a picture")); }; i.src = u; });
  const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return new Promise(res => cv.toBlob(b => res(b), "image/jpeg", 0.86));
}
// a theme from a picture's colors: the hue most of it leans to for the surfaces, its boldest for the accent
export async function themeFromPicture(blob, name) {
  const img = await new Promise((res, rej) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => rej(new Error("not a picture")); i.src = u; });
  const cv = document.createElement("canvas");
  cv.width = 48; cv.height = 48;
  const g = cv.getContext("2d", {willReadFrequently: true});
  g.drawImage(img, 0, 0, 48, 48);
  const px = g.getImageData(0, 0, 48, 48).data, weight = new Array(36).fill(0), chroma = new Array(36).fill(0), count = new Array(36).fill(0);
  let x = 0, y = 0, cs = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [, C, h] = toOklch("#" + [px[i], px[i + 1], px[i + 2]].map(v => v.toString(16).padStart(2, "0")).join(""));
    n++; cs += C;
    if (C < 0.02) continue;
    x += C * Math.cos(h * Math.PI / 180); y += C * Math.sin(h * Math.PI / 180);
    const b = Math.floor(h / 10) % 36;
    weight[b] += C * C; chroma[b] += C; count[b]++;
  }
  // (the surfaces: the hue the picture leans to overall; the accent: its boldest color that covers a fair part of it)
  const hue = Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
  let top = 0;
  for (let i = 1; i < 36; i++) if (weight[i] > weight[top]) top = i;
  const bold = count[top] ? chroma[top] / count[top] : 0.1;
  return {id: "my-" + Date.now().toString(36), name: name || "From my picture", family: "Yours", hue, tint: clamp((cs / n) / 0.04, 0.4, 1.6),
    accentHue: count[top] ? top * 10 + 5 : hue, accentChroma: clamp(bold * 1.3, 0.09, 0.19), pattern: ""};
}
