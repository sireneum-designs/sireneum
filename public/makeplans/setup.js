// Setup questionnaire: tap-through screens → one JSON answer set, sent to sireneum.com's makeplans API
// (netlify/functions/makeplans.mts in the sireneum repo) with the chosen drawings. The answers JSON is exactly what
// tools/configure.mjs reads. themes.js, shared.js, icons.js and terms.js are copied in from ../public at deploy.
import { PALETTES, FONTS, CORNERS, paletteOf, shufflePalette, isHex, customPalette } from "./themes.js";
import { EVENT_TYPES, TRIP_STEPS } from "./shared.js";
import { icon, EMBLEMS, installSketchFilter } from "./icons.js";
import { TERMS_HTML, BETA_NOTE_HTML } from "./terms.js";

installSketchFilter();
const ic = (k, size = 40) => icon(k, { size });

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Phoenix";

const A = {
  name: "", emblem: "leaf", size: "6-10",
  types: ["trip", "dinner", "holiday"],
  tripSteps: ["lodging", "rooms", "rides", "meals", "groceries", "activities", "bring", "tab", "photos"],
  features: { birthdays: true, surprises: true, payments: true, suggestions: false },
  theme: { palette: "sage", mode: "light", font: "friendly", corners: "round", colors: null, words: ["", "", ""] }, lookNote: "",
  feel: ["", "", ""], pictures: 0,
  madlibs: ["", "", ""],
  domain: { kind: "free", name: "" },
  firstEvent: { title: "", start: "", end: "", where: "" },
  invitees: [{ name: "", email: "" }, { name: "", email: "" }],
  owner: { name: "", email: "" }, admins: "", notes: "", timezone: tz,
};

const SIZES = [["2-5", "p2", "2–5"], ["6-10", "p6", "6–10"], ["11-20", "p11", "11–20"], ["20+", "p20", "20+"]];
const EXTRAS = [["birthdays", "birthdays", "Birthdays"], ["surprises", "surprises", "Surprises", "Hide a plan from someone"], ["payments", "payments", "Pay links", "Venmo, Zelle…"], ["suggestions", "suggestions", "Idea box", "Ask for app fixes"]];
const MODES = [["light", "light", "Light"], ["dark", "dark", "Dark"], ["auto", "auto", "Match phone"]];
const DOMAINS = [["free", "free", "Free", "yourname.netlify.app"], ["custom", "globe", "Your own", "yourname.com · about $15/yr"]];

const STEPS = ["code", "who", "what", "feel", "trip", "look", "web", "first", "you", "draw", "review", "survey", "sent"];
const API = "/api/makeplans";
const PICS = [null, null]; // resized JPEG blobs for the inspiration pictures
let at = 0;
const visible = () => STEPS.filter((s) => s !== "trip" || A.types.includes("trip"));

// ---------- building the tiles ----------
const tile = (key, ico, label, small, on) =>
  `<button type="button" class="tile" data-k="${esc(key)}" aria-pressed="${!!on}"><span class="e">${ic(ico)}</span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ""}</button>`;
const swatch = (c) => `<span class="chips3"><span style="background:${c.accent}"></span><span style="background:${c.accent2}"></span><span style="background:${c.bg}"></span></span>`;
function draw() {
  $("emojis").innerHTML = EMBLEMS.map((e) => `<button type="button" data-k="${e}" aria-pressed="${A.emblem === e}" aria-label="${e}">${ic(e, 36)}</button>`).join("");
  $("size").innerHTML = SIZES.map(([k, e, l]) => tile(k, e, l, "", A.size === k)).join("");
  $("types").innerHTML = Object.entries(EVENT_TYPES).map(([k, t]) => tile(k, k, t.label, "", A.types.includes(k))).join("");
  $("steps").innerHTML = Object.entries(TRIP_STEPS).filter(([k]) => k !== "who")
    .map(([k, s]) => tile(k, k, s.label, "", A.tripSteps.includes(k))).join("");
  $("extras").innerHTML = EXTRAS.map(([k, e, l, sm]) => tile(k, e, l, sm, A.features[k])).join("");
  const side = A.theme.mode === "dark" ? "dark" : "light";
  const STANDARD = ["sage", "ocean", "sand"];
  $("palettes").innerHTML = STANDARD.map((k) => `<button type="button" data-k="${k}" aria-pressed="${A.theme.palette === k}">${swatch(PALETTES[k][side])}${PALETTES[k].label}</button>`).join("");
  const customC = A.theme.colors || { accent: "#B5A08C", accent2: "#0A0906", bg: "#F0ECE4" };

  $("palette-more").innerHTML = `<button type="button" data-k="custom" aria-pressed="${A.theme.palette === "custom"}">${swatch(customC)}Custom</button>`
    + `<button type="button" data-k="madlibs" aria-pressed="${A.theme.palette === "madlibs"}">${GRAY_SWATCH}Mad Libs Style</button>`;
  const own = A.theme.palette === "custom";
  $("custom-colors").hidden = !own;
  $("madlibs").hidden = A.theme.palette !== "madlibs";
  if (own) for (const k of ["accent", "accent2", "bg"]) {
    const v = A.theme.colors[k];
    if (document.activeElement !== $(`hex-${k}`)) $(`hex-${k}`).value = v;
    $(`pick-${k}`).value = v;
  }
  $("mode").innerHTML = MODES.map(([k, e, l]) => `<button type="button" data-k="${k}" aria-pressed="${A.theme.mode === k}"><span class="aa">${ic(e, 30)}</span>${l}</button>`).join("");
  $("fonts").innerHTML = Object.entries(FONTS).map(([k, f]) => `<button type="button" data-k="${k}" aria-pressed="${A.theme.font === k}"><span class="aa" style="font-family:'${f.deco}'">Aa</span>${f.label}</button>`).join("");
  $("corners").innerHTML = Object.entries(CORNERS).map(([k, r]) => `<button type="button" data-k="${k}" aria-pressed="${A.theme.corners === k}"><span style="width:34px;height:24px;border:3px solid currentColor;border-radius:${parseInt(r) / 2}px"></span>${k[0].toUpperCase() + k.slice(1)}</button>`).join("");
  $("domain").innerHTML = DOMAINS.map(([k, e, l, sm]) => tile(k, e, l, sm, A.domain.kind === k)).join("");
  $("domain-want").hidden = A.domain.kind !== "custom";
  $("sub-want").hidden = A.domain.kind !== "free";
  preview();
}
function preview() {
  const p = shownPalette(), dark = A.theme.mode === "dark" || (A.theme.mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  const c = dark ? p.dark : p.light, f = FONTS[A.theme.font], s = $("ph").style;
  for (const [k, v] of Object.entries({ bg: c.bg, surface: c.surface, line: c.line, accent: c.accent, text: c.text, strong: c.strong, muted: c.muted, on: dark ? c.bg : "#fff" })) s.setProperty(`--p-${k}`, v);
  s.setProperty("--p-r", CORNERS[A.theme.corners]);
  s.setProperty("--p-deco", `"${f.deco}", sans-serif`);
  s.setProperty("--p-body", `"${f.body}", sans-serif`);
  $("ph-k").innerHTML = `${icon(A.emblem, { size: 14, stroke: 2.4 })} ${esc(A.name || "Our planner")}`;
}

// A bank of adjectives for "Surprise me" and for blanks left empty.
const ADJECTIVES = ["sunny", "cozy", "breezy", "golden", "chaotic", "mellow", "sparkly", "rustic", "salty", "dreamy", "spicy", "frosty",
  "wild", "peaceful", "festive", "woodsy", "bright", "lazy", "bold", "tropical", "earthy", "cheerful", "moody", "zesty", "fuzzy", "elegant"];
function surpriseWords() {
  const pool = [...ADJECTIVES];
  return [0, 1, 2].map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}
function setMadlibs(words) {
  words.forEach((w, i) => { A.madlibs[i] = A.theme.words[i] = w; const t = $(`mc-${i}`); t.value = w; grow(t); });
}

// Mad Libs colors are decided by us later, so everything shows them in grays until then.
const GRAYS = { accent: "#4A4A4A", accent2: "#9A9A9A", bg: "#F1F1F1" };
const GRAY_SWATCH = `<span class="chips3"><span style="background:${GRAYS.accent}"></span><span style="background:${GRAYS.accent2}"></span><span style="background:${GRAYS.bg}"></span></span>`;
const shownPalette = () => (A.theme.palette === "madlibs" ? customPalette(GRAYS) : paletteOf(A.theme));

// Single-choice rows (data-one) and multi-choice rows, by container id.
const handlers = {
  emojis: (k) => { A.emblem = k; },
  size: (k) => { A.size = k; },
  types: (k) => { A.types = A.types.includes(k) ? A.types.filter((x) => x !== k) : [...A.types, k]; },
  steps: (k) => { A.tripSteps = A.tripSteps.includes(k) ? A.tripSteps.filter((x) => x !== k) : [...A.tripSteps, k]; },
  extras: (k) => { A.features[k] = !A.features[k]; },
  palettes: (k) => { A.theme.palette = k; },
  // Custom starts from a fresh random set; Mad Libs waits for three words.
  "palette-more": (k) => { A.theme.palette = k; if (k === "custom" && !A.theme.colors) A.theme.colors = shufflePalette(); },
  "color-tools": () => { A.theme.colors = shufflePalette(); },
  mode: (k) => { A.theme.mode = k; },
  fonts: (k) => { A.theme.font = k; },
  corners: (k) => { A.theme.corners = k; },
  domain: (k) => { A.domain.kind = k; },
};
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-k]");
  const box = b?.parentElement;
  if (!b || !handlers[box.id]) return;
  handlers[box.id](b.dataset.k);
  draw();
});
const bind = (id, set) => $(id).addEventListener("input", (e) => { set(e.target.value.trim()); preview(); });
bind("name", (v) => { A.name = v; });
// Own colors: a color wheel or a typed hex code, kept in step.
for (const k of ["accent", "accent2", "bg"]) {
  $(`pick-${k}`).addEventListener("input", (e) => { A.theme.colors[k] = e.target.value.toUpperCase(); draw(); });
  $(`hex-${k}`).addEventListener("input", (e) => {
    const v = e.target.value.trim().replace(/^#?/, "#");
    e.target.classList.toggle("bad", !isHex(v));
    if (isHex(v)) { A.theme.colors[k] = v.toUpperCase(); draw(); }
  });
}
bind("lookNote", (v) => { A.lookNote = v; });
// The blanks grow with what's typed, so longer answers stay readable.
const grow = (t) => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; };
[0, 1, 2].forEach((i) => $(`ml-${i}`).addEventListener("input", (e) => { grow(e.target); A.feel[i] = e.target.value.trim(); }));
$("ml-surprise").addEventListener("click", () => setMadlibs(surpriseWords()));
[0, 1, 2].forEach((i) => $(`mc-${i}`).addEventListener("input", (e) => { grow(e.target); A.madlibs[i] = A.theme.words[i] = e.target.value.trim(); }));
// Jump back to an earlier screen from a link (the Mad Libs box points at The feel).
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-go]");
  if (!b) return;
  at = visible().indexOf(b.dataset.go);
  show();
});
// Inspiration pictures: shrunk in the browser to 1600 px JPEGs, so two always fit Netlify's 8 MB form limit.
const PIC_EMPTY = () => `${ic("photos", 34)}<span>Add a picture</span>`;
function shrink(file, max = 1600) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? ok(b) : no(new Error("Couldn't read that picture."))), "image/jpeg", 0.82);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => no(new Error("Couldn't read that picture."));
    img.src = URL.createObjectURL(file);
  });
}
function drawPic(i) {
  const box = document.querySelector(`.pic[data-i="${i}"]`);
  box.querySelector("img")?.remove(); box.querySelector(".x")?.remove();
  $(`pic-in-${i}`).innerHTML = PICS[i] ? "" : PIC_EMPTY();
  if (PICS[i]) {
    box.insertAdjacentHTML("beforeend", `<img alt="Inspiration picture ${i + 1}"><button type="button" class="x" data-del="${i}" aria-label="Remove picture">×</button>`);
    box.querySelector("img").src = URL.createObjectURL(PICS[i]);
  }
  A.pictures = PICS.filter(Boolean).length;
}
[0, 1].forEach((i) => {
  drawPic(i);
  $(`pic-${i}`).addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { PICS[i] = await shrink(f); } catch (err) { alert(err.message); }
    e.target.value = "";
    drawPic(i);
  });
});
document.addEventListener("click", (ev) => {
  const x = ev.target.closest("[data-del]");
  if (!x) return;
  ev.preventDefault();
  PICS[Number(x.dataset.del)] = null;
  drawPic(Number(x.dataset.del));
});
bind("domainName", (v) => { A.domain.name = v.toLowerCase(); });
bind("subName", (v) => { A.domain.name = v.toLowerCase().replace(/[^a-z0-9-]/g, ""); });
bind("evTitle", (v) => { A.firstEvent.title = v; });
bind("evStart", (v) => { A.firstEvent.start = v; if (!A.firstEvent.end || A.firstEvent.end < v) { A.firstEvent.end = v; $("evEnd").value = v; } });
bind("evEnd", (v) => { A.firstEvent.end = v; });
bind("evWhere", (v) => { A.firstEvent.where = v; });
// "TBD" ticks: clear and lock the fields, so it's clear they're left for later (the app asks again then).
function tbd(box, ids, flag) {
  $(box).addEventListener("change", () => {
    const on = $(box).checked;
    A.firstEvent[flag] = on;
    for (const id of ids) { $(id).disabled = on; if (on) { $(id).value = ""; $(id).dispatchEvent(new Event("input")); } }
  });
}
tbd("datesTbd", ["evStart", "evEnd"], "datesTbd");
tbd("whereTbd", ["evWhere"], "whereTbd");
// Invitees: name + email rows. Only complete rows with a valid email are sent.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function drawPeople() {
  $("people").innerHTML = A.invitees.map((p, i) => `<div class="person">
    <input data-p="${i}" data-f="name" value="${esc(p.name)}" maxlength="40" placeholder="Name" aria-label="Name ${i + 1}" autocomplete="off">
    <input data-p="${i}" data-f="email" value="${esc(p.email)}" maxlength="120" placeholder="Email" aria-label="Email ${i + 1}" type="email" inputmode="email" autocomplete="off" autocapitalize="off">
    <button type="button" class="x" data-rm="${i}" aria-label="Remove">×</button></div>`).join("");
}
$("people").addEventListener("input", (e) => {
  const t = e.target, p = A.invitees[Number(t.dataset.p)];
  if (!p) return;
  p[t.dataset.f] = t.value.trim();
  if (t.dataset.f === "email") t.classList.toggle("bad", !!t.value.trim() && !EMAIL.test(t.value.trim()));
});
$("people").addEventListener("click", (e) => {
  const b = e.target.closest("[data-rm]");
  if (!b) return;
  A.invitees.splice(Number(b.dataset.rm), 1);
  if (!A.invitees.length) A.invitees.push({ name: "", email: "" });
  drawPeople();
});
$("add-person").addEventListener("click", () => {
  if (A.invitees.length >= 40) return alert("40 at a time. You can add more in the app.");
  A.invitees.push({ name: "", email: "" });
  drawPeople();
  $("people").lastElementChild.querySelector("input").focus();
});
const goodInvitees = () => A.invitees.filter((p) => EMAIL.test(p.email)).map((p) => ({ name: p.name || p.email.split("@")[0], email: p.email.toLowerCase() }));
drawPeople();
bind("you", (v) => { A.owner.name = v; });
bind("email", (v) => { A.owner.email = v.toLowerCase(); });
bind("admins", (v) => { A.admins = v; });
bind("notes", (v) => { A.notes = v; });
$("tz").textContent = `🕒 Times shown in ${tz.replace(/_/g, " ")}`;

// ---------- beta run: code, timing, pictures, drawings ----------
const store = {
  get: () => { try { return JSON.parse(localStorage.getItem("mp_run") || "null"); } catch { return null; } },
  set: (v) => { try { localStorage.setItem("mp_run", JSON.stringify(v)); } catch { /* private mode */ } },
  del: () => { try { localStorage.removeItem("mp_run"); } catch { /* */ } },
};
let RUN = store.get();
if (RUN?.code) $("code").value = RUN.code;
async function post(path, body) {
  if (!RUN) throw new Error("Start with your beta code.");
  const r = await fetch(`${API}/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: RUN.id, token: RUN.token, ...body }) }).catch(() => null);
  const d = await r?.json().catch(() => ({}));
  if (!r?.ok) throw new Error(d?.error || "Couldn't reach the server. Check your connection and try again.");
  return d;
}
// Time on each screen (sent as you go, so we can see where people slow down or stop).
const TIMES = {};
let stepStart = Date.now(), stepKey = "code";
function leave(next) {
  const ms = Date.now() - stepStart;
  TIMES[stepKey] = (TIMES[stepKey] || 0) + ms;
  if (RUN && stepKey !== "sent") post("progress", { step: stepKey, ms, next, answers: { ...A, invitees: goodInvitees() } }).catch(() => {});
  if (RUN && stepKey === "feel") uploadPics().catch(() => {}); // so a reload later doesn't lose them
}
$("terms").innerHTML = TERMS_HTML;
$("beta-note").innerHTML = BETA_NOTE_HTML;

// Drawings: up to 3 kept versions; tap to choose. Failed tries don't count.
const MAX_TRIES = 3;
let VERS = [], CHOSEN = 0, polling = null, picSig = "";
const chosenVersion = () => VERS.find((v) => v.n === CHOSEN && v.status === "done");
const blobToB64 = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function uploadPics() {
  const sig = PICS.map((b) => (b ? b.size : 0)).join(",");
  if (sig === picSig) return;
  await post("pictures", { pictures: await Promise.all(PICS.filter(Boolean).map(blobToB64)) });
  picSig = sig;
}
async function startVersion() {
  $("draw-err").textContent = "";
  try {
    await uploadPics();
    await post("draw", { answers: { ...A, invitees: goodInvitees() } });
    await refresh();
  } catch (e) { $("draw-err").textContent = e.message; }
}
async function refresh() {
  if (!RUN) return;
  const r = await fetch(`${API}/draw?id=${RUN.id}&t=${RUN.token}`).catch(() => null);
  if (!r?.ok) return;
  VERS = (await r.json()).versions;
  if (!chosenVersion()) CHOSEN = VERS.filter((v) => v.status === "done").at(-1)?.n || 0;
  drawVers();
  const busy = VERS.some((v) => ["queued", "drawing", "checking"].includes(v.status));
  if (busy && !polling) polling = setInterval(refresh, 4000);
  if (!busy && polling) { clearInterval(polling); polling = null; }
}
const WAIT = { queued: "Sharpening pencils…", drawing: "Drawing…", checking: "Looking it over and fixing the details…" };
function drawVers() {
  const kept = VERS.filter((v) => v.status !== "failed");
  $("vers").innerHTML = VERS.slice().reverse().map((v) => {
    if (v.status === "done") return `<button type="button" class="ver" data-ver="${v.n}" aria-pressed="${v.n === CHOSEN}">
      <img class="scene" src="${v.urls.scene}" alt="Cover drawing, version ${v.n}">
      <span class="pair2"><img src="${v.urls.badge}" alt="Emblem"><img src="${v.urls.sticker}" alt="Sticker"></span>
      <span class="meta"><span>Scale: <b>${esc(v.scale)}</b></span><span class="pick">${v.n === CHOSEN ? "✓ Chosen" : "Choose"}</span></span>
      ${v.colors && A.theme.palette === "madlibs" ? `<span class="meta"><span>Colors from your words</span>${swatch(v.colors)}</span>` : ""}</button>`;
    if (v.status === "failed") return `<div class="ver bad">That version didn't come out, and we've been told. Try again, or carry on and send it without a drawing: your answers are saved, and we'll draw yours before your app launches. It doesn't count toward your 3.</div>`;
    return `<div class="ver wait"><span class="pencil">${ic("pencil", 44)}</span><span>${WAIT[v.status] || "Drawing…"}</span><small>Usually a minute or two. You can keep going and come back.</small></div>`;
  }).join("") || `<div class="ver wait">Starting…</div>`;
  const busy = VERS.some((v) => ["queued", "drawing", "checking"].includes(v.status));
  $("again").disabled = busy || kept.length >= MAX_TRIES;
  $("again-t").textContent = kept.length >= MAX_TRIES ? "That's all 3. Pick your favorite." : `Draw another (${kept.length} of ${MAX_TRIES})`;
}
async function enterDraw() {
  if (!VERS.length) { drawVers(); await refresh(); if (!VERS.length) await startVersion(); }
  else drawVers();
}
$("again").addEventListener("click", startVersion);
$("vers").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ver]");
  if (!b) return;
  CHOSEN = Number(b.dataset.ver);
  drawVers();
});
// End survey: how long it felt (we also measure the real time).
const FELTS = [["under-5", "Under 5 min"], ["5-10", "5–10 min"], ["10-20", "10–20 min"], ["20+", "Over 20 min"]];
let FELT = "";
function drawFelt() { $("felt").innerHTML = FELTS.map(([k, l]) => `<button type="button" data-felt="${k}" aria-pressed="${FELT === k}">${l}</button>`).join(""); }
$("felt").addEventListener("click", (e) => { const b = e.target.closest("[data-felt]"); if (b) { FELT = b.dataset.felt; drawFelt(); } });

// ---------- moving between screens ----------
const need = {
  code: async () => {
    if (!$("agree").checked) return "Please agree to the terms first.";
    const code = $("code").value.trim().toUpperCase();
    if (!code) return "Enter your beta code.";
    if (RUN && RUN.code === code) return "";
    const r = await fetch(`${API}/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok) return d?.error || "Couldn't check the code. Check your connection.";
    RUN = { id: d.id, token: d.token, code };
    store.set(RUN);
    return "";
  },
  draw: () => (VERS.some((v) => v.status === "done") || VERS.length >= MAX_TRIES || confirm("No drawing yet. Continue without one? We'll draw it before launch.") ? "" : "Wait for the drawing, or continue."),
  who: () => (A.name ? "" : "Give your group a name."),
  what: () => (A.types.length ? "" : "Pick at least one."),
  // Blanks left empty under Mad Libs are filled from the adjective bank (no nagging).
  look: () => {
    if (A.theme.palette === "madlibs") { const fill = surpriseWords(); setMadlibs(A.madlibs.map((w, i) => w || fill[i])); }
    return "";
  },
  first: () => (A.invitees.some((p) => p.email && !EMAIL.test(p.email)) ? "One of the emails doesn't look right." : ""),
  you: () => (!A.owner.name ? "Add your name." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(A.owner.email) ? "Check your email." : ""),
};
function show() {
  const list = visible(), key = list[at];
  for (const s of document.querySelectorAll("section[data-step]")) s.classList.toggle("here", s.dataset.step === key);
  $("bar").innerHTML = list.slice(1, -2).map((_, i) => `<i class="${i < at ? "on" : ""}"></i>`).join("");
  $("bar").hidden = key === "code" || key === "sent";
  $("back").hidden = at === 0 || ["survey", "sent", "who"].includes(key);
  $("next").hidden = key === "sent";
  $("next").textContent = { code: "Start", review: "Send it", survey: "Done" }[key] || "Next";
  if (key === "look") draw();
  if (key === "draw") enterDraw();
  if (key === "review") summary();
  if (key === "survey") drawFelt();
  stepStart = Date.now(); stepKey = key;
  scrollTo(0, 0);
}
function summary() {
  const t = A.types.map((k) => ic(k, 22)).join(" ");
  const rows = [
    [A.emblem, `<b>${esc(A.name)}</b> · ${esc(A.size)} people`],
    ["calendar", `<span class="inl">${t}</span>`],
    ...(A.feel.some(Boolean) || A.pictures ? [["sun", [A.feel.filter(Boolean).map(esc).join(" · "), A.pictures && `${A.pictures} picture${A.pictures > 1 ? "s" : ""}`].filter(Boolean).join(" · ")]] : []),
    ...(A.types.includes("trip") ? [["trip", A.tripSteps.length ? `<span class="inl">${A.tripSteps.map((k) => ic(k, 22)).join(" ")}</span>` : "Just RSVPs"]] : []),
    ["palette", `${A.theme.palette === "madlibs" ? GRAY_SWATCH : swatch(paletteOf(A.theme).light)} ${A.theme.palette === "custom" ? "Custom colors" : A.theme.palette === "madlibs" ? `Mad Libs: ${esc(A.madlibs.filter(Boolean).join(", "))} (colors to come)` : PALETTES[A.theme.palette].label} · ${A.theme.mode} · ${FONTS[A.theme.font].label}`],
    ["globe", A.domain.kind === "custom" ? `Own address${A.domain.name ? `: ${esc(A.domain.name)}` : ""}` : `Free: ${esc(A.domain.name || "yourname")}.netlify.app`],
    ...(A.firstEvent.title ? [["pin", `${esc(A.firstEvent.title)} · ${A.firstEvent.start ? esc(A.firstEvent.start) : "dates TBD"} · ${A.firstEvent.where ? esc(A.firstEvent.where) : "place TBD"}`]] : []),
    ...(goodInvitees().length ? [["p6", `Invited: ${goodInvitees().map((p) => esc(p.name)).join(", ")}`]] : []),
    ["person", `${esc(A.owner.name)} · ${esc(A.owner.email)}`],
    ...(chosenVersion() ? [["palette", `<span class="thumbs"><img src="${chosenVersion().urls.badge}" alt=""><img src="${chosenVersion().urls.sticker}" alt=""> Version ${chosenVersion().n}</span>`]] : []),
  ];
  $("sum").innerHTML = rows.map(([e, h]) => `<div><span class="e">${ic(e, 28)}</span><span>${h}</span></div>`).join("");
}
async function send() {
  $("err").textContent = "";
  A.theme.words = [...A.madlibs];
  const answers = { ...A, invitees: goodInvitees() };
  await post("submit", { answers, chosen: CHOSEN, activeMs: Object.values(TIMES).reduce((x, y) => x + y, 0) + (Date.now() - stepStart) });
  store.del();
}
$("next").addEventListener("click", async () => {
  const key = visible()[at];
  $("next").disabled = true;
  try {
    const msg = await need[key]?.();
    if (msg) { alert(msg); return; }
    if (key === "review") {
      try { await send(); } catch (e) { $("err").textContent = e.message; return; }
    }
    if (key === "survey") await post("survey", { felt: FELT, text: $("fb").value.trim() }).catch(() => {});
    leave(visible()[at + 1]);
    at = Math.min(at + 1, visible().length - 1);
    show();
  } finally { $("next").disabled = false; }
});
$("back").addEventListener("click", () => { leave(visible()[at - 1]); at = Math.max(0, at - 1); show(); });

for (const el of document.querySelectorAll("[data-ico]")) el.innerHTML = icon(el.dataset.ico, { size: 18, stroke: 2.2 });
$("ico-shuffle").innerHTML = ic("shuffle", 20);
$("ico-surprise").innerHTML = ic("shuffle", 20);
$("ico-plus").innerHTML = ic("plus", 18);
$("ico-done").innerHTML = ic("check", 72);
$("ico-again").innerHTML = ic("shuffle", 20);
draw();
show();
resumeRun();

// ---------- picking up where you left off ----------
// Answers are saved as you go (each Next). A reload, a closed tab or a failed drawing doesn't lose them:
// on this device the run's id is remembered, so the questionnaire reopens on the screen you were on.
async function resumeRun() {
  if (!RUN) return;
  const r = await fetch(`${API}/resume?id=${RUN.id}&t=${RUN.token}`).catch(() => null);
  if (!r?.ok) return;
  const d = await r.json();
  if (d.status !== "draft") { store.del(); RUN = null; $("code").value = ""; return; }
  const a = d.answers || {};
  if (!a.name && !d.lastStep) return;
  const merge = (to, from) => { for (const [k, v] of Object.entries(from || {})) to[k] = v && typeof v === "object" && !Array.isArray(v) && to[k] && typeof to[k] === "object" ? merge({ ...to[k] }, v) : v; return to; };
  merge(A, a);
  const val = (id, v) => { if ($(id) && v != null) $(id).value = v; };
  val("name", A.name); val("lookNote", A.lookNote);
  [0, 1, 2].forEach((i) => { val(`ml-${i}`, A.feel[i]); val(`mc-${i}`, A.madlibs[i]); });
  val(A.domain.kind === "custom" ? "domainName" : "subName", A.domain.name);
  val("evTitle", A.firstEvent.title); val("evStart", A.firstEvent.start); val("evEnd", A.firstEvent.end); val("evWhere", A.firstEvent.where);
  for (const [box, ids, flag] of [["datesTbd", ["evStart", "evEnd"], "datesTbd"], ["whereTbd", ["evWhere"], "whereTbd"]]) {
    $(box).checked = Boolean(A.firstEvent[flag]); ids.forEach((id) => { $(id).disabled = $(box).checked; });
  }
  val("you", A.owner.name); val("email", A.owner.email); val("admins", A.admins); val("notes", A.notes);
  if (!A.invitees?.length) A.invitees = [{ name: "", email: "" }];
  // Their pictures are on the server; bring them back so nothing is re-sent or lost.
  for (let i = 0; i < (d.pictures || 0); i++) {
    const p = await fetch(`${API}/picture?id=${RUN.id}&t=${RUN.token}&i=${i}`).catch(() => null);
    if (p?.ok) PICS[i] = await p.blob();
  }
  [0, 1].forEach(drawPic);
  picSig = PICS.map((b) => (b ? b.size : 0)).join(",");
  $("agree").checked = true;
  drawPeople(); draw(); preview();
  const list = visible(), i = list.indexOf(d.lastStep);
  at = i > 0 ? i : list.indexOf("who");
  show();
  await refresh();
  const note = document.createElement("p");
  note.className = "hint resumed";
  note.innerHTML = `Welcome back. Your answers were saved. <button type="button" class="linkish" id="start-over">Start over</button>`;
  document.querySelector(`[data-step="${list[at]}"] h2, [data-step="${list[at]}"] h1`)?.after(note);
  $("start-over").addEventListener("click", () => { if (confirm("Clear your answers and start over?")) { store.del(); location.reload(); } });
}
