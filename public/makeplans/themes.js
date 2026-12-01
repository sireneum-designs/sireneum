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
  const p = PALETTES[theme.palette] || PALETTES.sage;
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
