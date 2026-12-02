// Sireneum line icons: simple, black-and-white, in the manner of architectural drafting.
// Lines run slightly past their corners (construction overshoot), hidden edges are dashed, and a light
// displacement filter gives a hand-sketched wobble. Drawn on a 48 × 48 grid in currentColor.
// Shared by the app (public/app.js) and the setup questionnaire (setup/setup.js).

const f = (n) => Math.round(n * 10) / 10;
const O = 1.8; // overshoot past each corner
// A line that runs a little past both ends.
const L = (x1, y1, x2, y2, o = O) => {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = (dx / len) * o, uy = (dy / len) * o;
  return `M${f(x1 - ux)} ${f(y1 - uy)}L${f(x2 + ux)} ${f(y2 + uy)}`;
};
// A rectangle drawn as four overshooting lines.
const R = (x, y, w, h, o = O) => L(x, y, x + w, y, o) + L(x + w, y, x + w, y + h, o) + L(x + w, y + h, x, y + h, o) + L(x, y + h, x, y, o);
// A closed polyline drawn edge by edge (so corners overshoot too).
const PG = (pts, o = O) => pts.map((p, i) => L(...p, ...pts[(i + 1) % pts.length], o)).join("");
const PL = (pts, o = O) => pts.slice(0, -1).map((p, i) => L(...p, ...pts[i + 1], o)).join("");
const C = (cx, cy, r) => `M${f(cx - r)} ${cy}a${r} ${r} 0 1 0 ${f(2 * r)} 0a${r} ${r} 0 1 0 ${f(-2 * r)} 0`;
const A = (cx, cy, r, a0, a1) => { // arc, degrees, 0 = east, clockwise
  const p = (a) => [f(cx + r * Math.cos((a * Math.PI) / 180)), f(cy + r * Math.sin((a * Math.PI) / 180))];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
// Small drafting marks: a center cross, and a dimension line with ticks.
const X = (cx, cy, s = 2.2) => `M${f(cx - s)} ${cy}H${f(cx + s)}M${cx} ${f(cy - s)}V${f(cy + s)}`;
const DIM = (x1, x2, y) => `M${x1} ${y}H${x2}M${f(x1 - 1)} ${f(y + 1)}L${f(x1 + 1)} ${f(y - 1)}M${f(x2 - 1)} ${f(y + 1)}L${f(x2 + 1)} ${f(y - 1)}`;
// A person in plan-ish shorthand: head and shoulders.
const P = (x, y, s = 1) => C(x, y, 3.2 * s) + A(x, y + 11 * s, 7 * s, 200, 340);

// Each icon: { d: solid strokes, h: hidden (dashed) strokes, a: accent strokes (only where color earns attention) }
const I = {
  // ----- group emblems -----
  leaf:     { d: "M12 38C10 22 22 10 38 10C38 26 26 38 12 38Z" + L(12, 38, 30, 18), h: L(20, 31, 17, 22) + L(26, 25, 31, 27) },
  tree:     { d: PG([[24, 6], [36, 26], [12, 26]]) + PG([[24, 16], [38, 36], [10, 36]]) + L(24, 36, 24, 43), h: L(6, 43, 42, 43) },
  mountain: { d: PL([[4, 40], [18, 16], [26, 28], [32, 20], [44, 40]]) + L(4, 40, 44, 40), h: PL([[14, 23], [18, 26], [22, 23]], 0) },
  wave:     { d: "M4 26C10 18 16 18 20 24S30 30 36 22 44 18 44 18" + "M4 36C10 28 16 28 20 34S30 40 36 32 44 28 44 28", h: L(4, 14, 44, 14) },
  sun:      { d: C(24, 24, 8) + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); return `M${f(24 + 13 * c)} ${f(24 + 13 * s)}L${f(24 + 19 * c)} ${f(24 + 19 * s)}`; }).join(""), h: X(24, 24) },
  cactus:   { d: "M20 42V12a4 4 0 0 1 8 0v30" + "M20 28h-5a3 3 0 0 1-3-3v-7" + "M28 24h5a3 3 0 0 0 3-3v-5" + L(10, 42, 38, 42), h: L(24, 14, 24, 40) },
  house:    { d: PL([[6, 22], [24, 8], [42, 22]]) + R(10, 20, 28, 20) + R(20, 28, 8, 12, 1), h: L(10, 30, 20, 30) + L(28, 30, 38, 30) },
  heart:    { d: "M24 40C8 30 6 20 10 14s12-6 14 2c2-8 10-8 14-2s2 16-14 26Z", h: X(24, 24, 1.6) },
  star:     { d: PG([[24, 6], [29, 19], [43, 19], [32, 28], [36, 42], [24, 34], [12, 42], [16, 28], [5, 19], [19, 19]], 1.2), h: C(24, 25, 5) },
  tent:     { d: PL([[4, 40], [24, 8], [44, 40]]) + L(4, 40, 44, 40) + PL([[18, 40], [24, 28], [30, 40]], 1), h: L(24, 8, 24, 28) },
  boat:     { d: PL([[6, 30], [42, 30], [36, 38], [12, 38]]) + L(12, 38, 6, 30) + L(24, 30, 24, 8) + PL([[24, 10], [36, 26], [24, 26]]), h: L(2, 42, 46, 42) },
  compass:  { d: C(24, 24, 17) + PG([[24, 10], [28, 24], [24, 38], [20, 24]], 0.6), h: L(4, 24, 44, 24) + L(24, 4, 24, 44), a: PG([[24, 10], [28, 24], [20, 24]], 0) },

  // ----- group size -----
  p2:  { d: P(17, 16) + P(31, 16), h: L(6, 38, 42, 38) },
  p6:  { d: P(13, 15, 0.8) + P(24, 13, 0.8) + P(35, 15, 0.8) + P(18.5, 28, 0.8) + P(29.5, 28, 0.8), h: L(4, 42, 44, 42) },
  p11: { d: [8, 18, 28, 38].flatMap((x) => [P(x + 1, 12, 0.6), P(x + 1, 26, 0.6)]).join(""), h: L(4, 40, 44, 40) },
  p20: { d: [9, 17, 25, 33, 41].flatMap((x) => [C(x - 2, 12, 2.4), C(x - 2, 22, 2.4), C(x - 2, 32, 2.4)]).join(""), h: R(3, 6, 42, 32, 0) },

  // ----- event types -----
  trip:     { d: R(8, 16, 32, 24) + PL([[18, 16], [18, 10], [30, 10], [30, 16]], 1) + L(14, 16, 14, 40, 0) + L(34, 16, 34, 40, 0), h: L(8, 28, 40, 28) },
  dinner:   { d: C(24, 24, 11) + C(24, 24, 6) + L(8, 12, 8, 36) + "M6 12v7a2 2 0 0 0 4 0v-7" + L(40, 12, 40, 36) + "M40 12c3 3 3 9 0 11", h: X(24, 24, 1.4) },
  party:    { d: L(4, 10, 44, 10) + PL([[6, 10], [10, 20], [14, 10]], 0.6) + PL([[18, 10], [22, 20], [26, 10]], 0.6) + PL([[30, 10], [34, 20], [38, 10]], 0.6), h: "M8 30c4-4 8 4 12 0s8-4 12 0 6 2 8 0" + L(10, 40, 38, 40), a: PG([[18, 10], [22, 20], [26, 10]], 0) },
  holiday:  { d: R(8, 20, 32, 20) + R(6, 14, 36, 6) + L(24, 14, 24, 40) + "M24 14c-6-8-12-6-10-1M24 14c6-8 12-6 10-1", h: L(8, 30, 40, 30) },
  birthday: { d: R(10, 24, 28, 16) + L(6, 40, 42, 40) + L(18, 24, 18, 18, 0.6) + L(24, 24, 24, 16, 0.6) + L(30, 24, 30, 18, 0.6) + "M18 15c-1-2 1-3 0-5M24 13c-1-2 1-3 0-5M30 15c-1-2 1-3 0-5", h: "M10 31c3 3 6 3 9 0s6-3 9 0 6 3 10 0" },
  reunion:  { d: C(24, 24, 9) + R(20, 6, 8, 4, 0.8) + R(20, 38, 8, 4, 0.8) + R(6, 20, 4, 8, 0.8) + R(38, 20, 4, 8, 0.8), h: C(24, 24, 15) },
  game:     { d: R(10, 10, 28, 28) + C(17, 17, 1.4) + C(31, 17, 1.4) + C(24, 24, 1.4) + C(17, 31, 1.4) + C(31, 31, 1.4), h: PL([[10, 10], [16, 6], [44, 6], [38, 10]], 0) + L(44, 6, 44, 32, 0) },
  brunch:   { d: "M10 18h22v10a10 10 0 0 1-10 10h-2a10 10 0 0 1-10-10Z" + "M32 21h3a4 4 0 0 1 0 8h-3" + L(6, 42, 38, 42), h: "M16 12c-1-2 1-3 0-5M22 12c-1-2 1-3 0-5M28 12c-1-2 1-3 0-5" },
  outing:   { d: PL([[24, 42], [24, 8]], 1) + PG([[24, 8], [38, 12], [24, 16]], 0.8), h: "M4 42c6-6 14-2 20-8s14-4 20-10" },
  surprise: { d: "M6 24c6-8 30-8 36 0" + "M6 24c6 8 30 8 36 0" + L(10, 38, 38, 10), h: C(24, 24, 5) },
  custom:   { d: "M24 42S12 28 12 19a12 12 0 0 1 24 0c0 9-12 23-12 23Z" + C(24, 19, 4), h: L(6, 42, 42, 42) },

  // ----- trip steps -----
  who:        { d: P(20, 14) + PL([[30, 32], [34, 36], [42, 26]], 0.6), h: L(6, 40, 42, 40) },
  rooms:      { d: R(10, 6, 28, 36) + R(13, 9, 10, 6, 0.6) + R(25, 9, 10, 6, 0.6), h: L(10, 22, 38, 22) + DIM(10, 38, 45) },
  rides:      { d: PL([[6, 30], [10, 20], [38, 20], [42, 30]]) + R(6, 30, 36, 6) + C(14, 38, 3.5) + C(34, 38, 3.5), h: L(14, 20, 16, 12, 0) + L(16, 12, 32, 12, 0) + L(32, 12, 34, 20, 0) },
  meals:      { d: C(24, 24, 10) + L(9, 14, 9, 34) + L(39, 14, 39, 34), h: C(24, 24, 15) + X(24, 24, 1.4) },
  groceries:  { d: PL([[4, 8], [10, 8], [14, 32], [38, 32], [42, 14], [12, 14]]) + C(17, 39, 2.6) + C(35, 39, 2.6), h: L(13, 22, 40, 22) + L(26, 14, 26, 32) },
  activities: { d: PL([[6, 40], [18, 18], [24, 28], [30, 22], [42, 40]]) + L(6, 40, 42, 40) + L(30, 22, 30, 8, 0.6) + PG([[30, 8], [38, 11], [30, 14]], 0.6), h: "M10 34c6-2 10 2 16-2" },
  pencil:     { d: "M10 38l4-12L32 8l8 8L22 34Z" + L(28, 12, 36, 20), h: L(14, 26, 22, 34) },
  bring:      { d: R(10, 16, 28, 26) + "M18 16v-4a6 6 0 0 1 12 0v4" + L(10, 26, 38, 26), h: R(20, 30, 8, 6, 0) },
  tab:        { d: PL([[12, 6], [36, 6], [36, 42], [32, 39], [28, 42], [24, 39], [20, 42], [16, 39], [12, 42], [12, 6]], 0.6), h: L(17, 14, 31, 14) + L(17, 21, 31, 21) + L(17, 28, 26, 28) },
  photos:     { d: R(6, 14, 36, 24) + PL([[16, 14], [19, 9], [29, 9], [32, 14]], 0.6) + C(24, 26, 7), h: X(24, 26, 1.6) + R(34, 17, 4, 3, 0) },

  lodging:    { d: PL([[6, 22], [24, 8], [42, 22]]) + R(10, 20, 28, 22) + R(14, 28, 9, 8, 0.6) + R(27, 28, 9, 14, 0.6), h: L(4, 42, 44, 42) + C(33.5, 36, 0.8) },

  chat:       { d: "M10 10h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H22l-9 8v-8h-3a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4Z", h: L(13, 18, 35, 18) + L(13, 24, 29, 24) },
  eye:        { d: "M4 24c6-9 13-14 20-14s14 5 20 14c-6 9-13 14-20 14S10 33 4 24Z" + C(24, 24, 6), h: X(24, 24, 1.4) },
  announce:   { d: PG([[8, 20], [30, 10], [30, 38], [8, 28]], 1) + R(4, 20, 4, 8, 0.6) + "M12 28l3 12h5l-2-11", h: "M35 18c3 2 3 10 0 12" + "M39 14c5 4 5 16 0 20" },

  // ----- extras -----
  birthdays:   null, // alias of birthday
  surprises:   null, // alias of surprise
  payments:    { d: C(18, 22, 10) + C(30, 28, 10), h: "M30 22v12M27 24.5c0-1.5 1.4-2.5 3-2.5s3 1 3 2.2c0 3-6 2-6 5 0 1.4 1.4 2.3 3 2.3s3-1 3-2.5" },
  suggestions: { d: "M18 30c-4-3-6-7-6-11a12 12 0 0 1 24 0c0 4-2 8-6 11v4H18Z" + L(19, 38, 29, 38, 0.6) + L(21, 42, 27, 42, 0.6), h: "M21 24l3 4 3-4", a: L(24, 2, 24, 4, 0) },

  // ----- light / dark -----
  light: { d: C(24, 24, 7) + [0, 60, 120, 180, 240, 300].map((a) => { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); return `M${f(24 + 11 * c)} ${f(24 + 11 * s)}L${f(24 + 16 * c)} ${f(24 + 16 * s)}`; }).join("") },
  dark:  { d: "M30 8a16 16 0 1 0 10 26A14 14 0 0 1 30 8Z", h: X(36, 14, 1.4) },
  auto:  { d: C(24, 24, 14) + L(24, 10, 24, 38, 0), h: "M24 10a14 14 0 0 1 0 28" },

  // ----- web address -----
  free:   { d: PG([[6, 24], [20, 10], [42, 10], [42, 38], [20, 38]], 1) + C(15, 24, 2.5), h: L(26, 20, 36, 20) + L(26, 28, 34, 28) },
  globe:  { d: C(24, 24, 17) + "M24 7c-6 6-6 28 0 34M24 7c6 6 6 28 0 34", h: L(7, 24, 41, 24) + "M10 15h28M10 33h28" },

  // ----- interface -----
  calendar: { d: R(7, 10, 34, 30) + L(7, 18, 41, 18) + L(16, 6, 16, 13, 0) + L(32, 6, 32, 13, 0), h: L(7, 29, 41, 29) + L(18.3, 18, 18.3, 40) + L(29.6, 18, 29.6, 40) },
  palette:  { d: "M24 6C13 6 6 14 6 23c0 10 8 17 16 17 3 0 4-2 3-4s0-5 4-5h5c5 0 8-3 8-8C42 13 34 6 24 6Z" + C(16, 20, 2.2) + C(24, 14, 2.2) + C(32, 19, 2.2) },
  pin:      null, // alias of custom
  person:   { d: P(24, 14, 1.2) },
  check:    { d: PL([[10, 25], [20, 34], [38, 14]], 0.8) },
  hourglass:{ d: L(12, 6, 36, 6) + L(12, 42, 36, 42) + "M14 6c0 10 10 12 10 18S14 32 14 42M34 6c0 10-10 12-10 18s10 8 10 18", h: L(19, 36, 29, 36) },
  door:     { d: R(12, 6, 24, 36) + L(6, 42, 42, 42) + C(30, 25, 1.4), h: A(12, 42, 24, 270, 360) },
  vote:     { d: R(8, 22, 32, 18) + L(16, 22, 16, 26, 0) + L(32, 22, 32, 26, 0) + R(18, 6, 12, 18, 0.8), h: PL([[21, 15], [23.5, 18], [28, 11]], 0) },
  shuffle:  { d: "M6 14h8c10 0 10 20 20 20h6" + "M6 34h8c4 0 6-3 8-7" + "M27 21c2-4 4-7 7-7h6" + PL([[36, 10], [40, 14], [36, 18]], 0.4) + PL([[36, 30], [40, 34], [36, 38]], 0.4) },
  plus:     { d: L(24, 10, 24, 38) + L(10, 24, 38, 24) },
  hello:    null, // alias of door
};
I.birthdays = I.birthday; I.surprises = I.surprise; I.pin = I.custom; I.hello = I.door;

// Beds in plan view, roughly to scale: a mattress outline, pillows, and the hidden line of the blanket fold.
const bed = (w, pillows = 2) => {
  const x = 24 - w / 2, pw = (w - 4 - (pillows - 1) * 2) / pillows;
  return { d: R(x, 6, w, 36, 1.2) + Array.from({ length: pillows }, (_, i) => R(x + 2 + i * (pw + 2), 9, pw, 6, 0.4)).join(""), h: L(x, 22, x + w, 22, 0) };
};
const BEDS = {
  king: bed(30), queen: bed(25), full: bed(21, 1), twin: bed(14, 1),
  bunk: { d: R(15, 6, 18, 36, 1.2) + R(17, 9, 14, 6, 0.4), h: R(12, 3, 18, 36, 0) + L(15, 22, 33, 22, 0) },
  sofa: { d: R(6, 16, 36, 18, 1.2) + R(6, 12, 36, 6, 0.6) + L(10, 18, 10, 34, 0) + L(38, 18, 38, 34, 0), h: L(24, 18, 24, 34) },
  air:  { h: R(12, 6, 24, 36, 0) + R(15, 9, 18, 6, 0) },
  crib: { d: R(14, 10, 20, 28, 1.2) + [18, 22, 26, 30].map((x) => L(x, 10, x, 38, 0)).join(""), h: L(10, 42, 38, 42) },
};
for (const [k, v] of Object.entries(BEDS)) I[`bed-${k}`] = v;

export const ICON_KEYS = Object.keys(I);
export const EMBLEMS = ["leaf", "tree", "mountain", "wave", "sun", "cactus", "house", "heart", "star", "tent", "boat", "compass"];

// The SVG for one icon. size in px; accent color only used for "a" strokes (call attention), else currentColor.
export function icon(name, { size = 28, stroke = 1.6, accent = "currentColor", label = "" } = {}) {
  const g = I[name] || I.custom;
  const parts = [
    g.d && `<path d="${g.d}"/>`,
    g.h && `<path d="${g.h}" stroke-dasharray="2.4 2.4" stroke-width="${f(stroke * 0.75)}" opacity="0.7"/>`,
    g.a && `<path d="${g.a}" stroke="${accent}" fill="${accent === "currentColor" ? "none" : accent}" fill-opacity="0.25"/>`,
  ].filter(Boolean).join("");
  return `<svg class="ico" viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><g filter="url(#sketch)">${parts}</g></svg>`;
}

// The hand-drawn wobble, defined once per page. Call before using icons.
export function installSketchFilter() {
  if (document.getElementById("sketch")) return;
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("width", "0"); s.setAttribute("height", "0"); s.setAttribute("aria-hidden", "true");
  s.style.position = "absolute";
  s.innerHTML = '<filter id="sketch" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="2.2"/></filter>';
  document.body.prepend(s);
}
