// Palettes, font pairs and corner styles. site.json picks one of each; the setup questionnaire shows the same swatches.
// Each palette has a light and a dark version. Keys must match setup/themes.js.
export const PALETTES = {
  sage:   { label: "Sage",   light: { bg: "#F5F4EE", surface: "#FFFFFF", line: "#E0DDD2", accent: "#3F7A5E", accentHi: "#2D5C46", accent2: "#E3A33B", text: "#2B2A26", strong: "#15140F", muted: "#6B675D" },
                             dark:  { bg: "#151A17", surface: "#1E2521", line: "#2F3832", accent: "#7DBB9C", accentHi: "#A3D4BA", accent2: "#F0B95A", text: "#E6EAE6", strong: "#FFFFFF", muted: "#9AA59E" } },
  ocean:  { label: "Ocean",  light: { bg: "#F2F6F8", surface: "#FFFFFF", line: "#D9E3E8", accent: "#1F6F8B", accentHi: "#15536A", accent2: "#F28C6B", text: "#22303A", strong: "#0E1A22", muted: "#5F717C" },
                             dark:  { bg: "#0F1A20", surface: "#16242C", line: "#243741", accent: "#6CC0DC", accentHi: "#9AD7EA", accent2: "#F7A88D", text: "#E2EDF2", strong: "#FFFFFF", muted: "#8EA5B1" } },
  sunset: { label: "Sunset", light: { bg: "#FBF4EE", surface: "#FFFFFF", line: "#EEDFD3", accent: "#C4553A", accentHi: "#9E3F28", accent2: "#E9A93A", text: "#33261F", strong: "#1C120D", muted: "#7A665B" },
                             dark:  { bg: "#1C1412", surface: "#271C19", line: "#3B2B26", accent: "#F08A6C", accentHi: "#F7AE96", accent2: "#F3C063", text: "#F2E6E0", strong: "#FFFFFF", muted: "#B39D93" } },
  berry:  { label: "Berry",  light: { bg: "#F8F3F6", surface: "#FFFFFF", line: "#EADCE4", accent: "#8E3B6B", accentHi: "#6F2B53", accent2: "#3E9E8F", text: "#2F2229", strong: "#190F15", muted: "#76606C" },
                             dark:  { bg: "#1A1318", surface: "#251B22", line: "#3A2B35", accent: "#E08BBA", accentHi: "#EDB0D2", accent2: "#6FCDBE", text: "#F0E5EB", strong: "#FFFFFF", muted: "#B29BA8" } },
  sand:   { label: "Sand",   light: { bg: "#F7F3EA", surface: "#FFFDF8", line: "#E7DECB", accent: "#8A6A2F", accentHi: "#6B5122", accent2: "#4F7A8A", text: "#2F2A20", strong: "#18140C", muted: "#756B57" },
                             dark:  { bg: "#17120B", surface: "#221A10", line: "#3A2D1A", accent: "#C9A050", accentHi: "#EAC97E", accent2: "#8FB8C4", text: "#EDE3CE", strong: "#FAF7F0", muted: "#B3A58A" } },
  slate:  { label: "Slate",  light: { bg: "#F3F4F6", surface: "#FFFFFF", line: "#DEE1E6", accent: "#3D4B9C", accentHi: "#2C3878", accent2: "#E0A12B", text: "#262A33", strong: "#11141A", muted: "#636A78" },
                             dark:  { bg: "#121419", surface: "#1A1D24", line: "#2B303A", accent: "#93A0F0", accentHi: "#B7C0F6", accent2: "#F0BE5A", text: "#E4E7EE", strong: "#FFFFFF", muted: "#99A0AE" } },
};

// ---------- custom colors: three picks (main, accent, background) → a full light and dark set ----------
const hexToHsl = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, s * 100, l * 100];
};
const hsl = (h, s, l) => {
  s = Math.max(0, Math.min(100, s)) / 100; l = Math.max(0, Math.min(100, l)) / 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const c = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return "#" + [c(0), c(8), c(4)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
};
export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || "").trim());
// Readable text and lines are derived from the main color's hue, so any three picks hold together.
export function customPalette({ accent, accent2, bg } = {}) {
  const A = hexToHsl(accent) || [150, 32, 36], B = hexToHsl(accent2) || [38, 75, 56], G = hexToHsl(bg) || [A[0], 20, 96];
  const [h, s] = A;
  return {
    label: "Your own",
    light: { bg: hsl(G[0], G[1], Math.max(G[2], 90)), surface: hsl(G[0], Math.min(G[1], 30), Math.min(100, Math.max(G[2], 90) + 3)),
      line: hsl(G[0], Math.min(G[1], 20), Math.max(G[2], 90) - 10), accent: hsl(h, s, Math.min(A[2], 42)), accentHi: hsl(h, s, Math.min(A[2], 42) - 9),
      accent2: hsl(B[0], B[1], B[2]), text: hsl(h, 12, 18), strong: hsl(h, 18, 8), muted: hsl(h, 7, 42) },
    dark: { bg: hsl(h, 14, 9), surface: hsl(h, 14, 13), line: hsl(h, 12, 21), accent: hsl(h, Math.min(s + 10, 70), 66), accentHi: hsl(h, Math.min(s + 10, 70), 76),
      accent2: hsl(B[0], B[1], Math.max(B[2], 62)), text: hsl(h, 10, 90), strong: "#FFFFFF", muted: hsl(h, 8, 62) },
  };
}
// A random but pleasant set: a muted main color, a warmer or cooler accent across the wheel, a pale tinted background.
export function shufflePalette(rand = Math.random) {
  const h = Math.round(rand() * 360), h2 = (h + 150 + Math.round(rand() * 60)) % 360;
  return { accent: hsl(h, 30 + rand() * 30, 30 + rand() * 10), accent2: hsl(h2, 55 + rand() * 25, 52 + rand() * 8), bg: hsl(h, 15 + rand() * 20, 95) };
}
// "Mad Libs" colors: three adjectives → a palette. Known words carry a hue and a mood; unknown words still give a
// stable color (hashed), so the same answers always produce the same suggestion. We fine-tune it at setup.
const WORD_HUES = {
  // [hue, saturation 0–100, lightness of the main color]
  sunny: [44, 80, 46], warm: [24, 65, 42], cozy: [20, 45, 36], fiery: [8, 75, 44], spicy: [4, 70, 42], loud: [350, 70, 44], wild: [330, 60, 40],
  chaotic: [300, 55, 40], fun: [190, 65, 40], silly: [280, 55, 50], sweet: [340, 50, 56], romantic: [345, 55, 42], fancy: [270, 40, 34],
  calm: [195, 30, 38], chill: [190, 35, 40], peaceful: [170, 25, 38], quiet: [210, 18, 40], sleepy: [235, 25, 42], dreamy: [255, 35, 52],
  cool: [205, 45, 38], breezy: [185, 45, 42], salty: [200, 50, 34], beachy: [185, 55, 42], tropical: [165, 60, 36], wet: [200, 60, 34],
  woodsy: [110, 30, 30], earthy: [30, 35, 32], rustic: [22, 40, 32], muddy: [32, 30, 28], outdoorsy: [120, 30, 32], green: [130, 40, 32],
  classic: [215, 40, 28], elegant: [250, 25, 28], serious: [220, 20, 26], fresh: [150, 50, 38], bright: [52, 85, 46], bold: [0, 70, 40],
  happy: [48, 85, 50], cheerful: [40, 85, 50], loving: [345, 60, 46], noisy: [12, 70, 46], hungry: [28, 75, 44], messy: [300, 40, 40],
  crazy: [315, 65, 44], festive: [355, 65, 40], snowy: [205, 25, 46], frosty: [195, 35, 46], spooky: [270, 30, 24], golden: [42, 70, 42],
};
const hashHue = (w) => [...w].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
// A whole answer ("chaotic in a fun way") uses its first known word; otherwise the phrase is hashed.
const wordTone = (w) => {
  const words = String(w || "").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const k of words) if (WORD_HUES[k]) return WORD_HUES[k];
  return words.length ? [hashHue(words.join("")), 50, 40] : null;
};
export function wordsPalette(words = []) {
  const [a, b, c] = words.map(wordTone);
  const m = a || b || c || [150, 32, 36];
  const acc = b || [(m[0] + 160) % 360, 70, 52];
  const mood = c || m; // the third word tints the background
  return { accent: hsl(m[0], m[1], m[2]), accent2: hsl(acc[0], Math.max(acc[1], 55), Math.max(acc[2], 50)), bg: hsl(mood[0], Math.min(mood[1], 35), 95) };
}

// The palette a site.json theme points at: a named one, or "custom" with theme.colors.
export const paletteOf = (theme = {}) => (theme.palette === "custom" ? customPalette(theme.colors)
  : theme.palette === "madlibs" ? customPalette(wordsPalette(theme.words || [])) : PALETTES[theme.palette] || PALETTES.sage);

// Google Fonts families for each pair: [headings, body].
export const FONTS = {
  friendly: { label: "Friendly", deco: "Nunito", body: "Nunito Sans", url: "family=Nunito:wght@600;700;800&family=Nunito+Sans:wght@400;600;700" },
  classic:  { label: "Classic",  deco: "Lora", body: "Source Sans 3", url: "family=Lora:wght@500;600;700&family=Source+Sans+3:wght@400;600;700" },
  modern:   { label: "Modern",   deco: "Space Grotesk", body: "Inter", url: "family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600" },
  playful:  { label: "Playful",  deco: "Fredoka", body: "Nunito Sans", url: "family=Fredoka:wght@500;600;700&family=Nunito+Sans:wght@400;600;700" },
};

export const CORNERS = { round: "16px", soft: "10px", square: "4px" };

// Picks the light or dark set (mode "auto" follows the phone) and writes the CSS variables.
export function applyTheme(theme = {}) {
  const p = paletteOf(theme);
  const dark = theme.mode === "dark" || (theme.mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  const c = dark ? p.dark : p.light;
  const f = FONTS[theme.font] || FONTS.friendly;
  const s = document.documentElement.style;
  const set = (k, v) => s.setProperty(k, v);
  set("--bg", c.bg); set("--surface", c.surface); set("--line", c.line);
  set("--accent", c.accent); set("--accent-hi", c.accentHi); set("--accent-2", c.accent2);
  set("--on-accent", dark ? c.bg : "#FFFFFF");
  set("--text", c.text); set("--text-strong", c.strong); set("--muted", c.muted);
  set("--danger", dark ? "#F08A6E" : "#C2523A");
  set("--radius", CORNERS[theme.corners] || CORNERS.round);
  set("--font-deco", `"${f.deco}", system-ui, sans-serif`);
  set("--font-accent", `"${f.deco}", system-ui, sans-serif`);
  set("--font-body", `"${f.body}", system-ui, -apple-system, sans-serif`);
  s.colorScheme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c.bg);
  if (!document.getElementById("theme-fonts")) {
    const l = document.createElement("link");
    l.id = "theme-fonts"; l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?${f.url}&display=swap`;
    document.head.append(l);
  }
  return { ...c, dark };
}

// A simple hills-and-sun cover drawn in the palette, used on trip covers (no photo needed).
export function coverSvg(c) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
<rect width="400" height="600" fill="${c.accent}"/><circle cx="290" cy="170" r="70" fill="${c.accent2}" opacity="0.9"/>
<path d="M0 330 Q90 250 190 310 T400 290 V600 H0Z" fill="${c.accentHi}" opacity="0.55"/>
<path d="M0 400 Q120 330 230 390 T400 370 V600 H0Z" fill="${c.accentHi}" opacity="0.8"/>
<path d="M0 470 Q140 420 260 465 T400 450 V600 H0Z" fill="${c.bg}" opacity="0.35"/></svg>`;
  return `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}')`;
}
