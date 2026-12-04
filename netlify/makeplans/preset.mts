// Quick Setup: ready-made looks with no AI drawing. Each version = a cover picture from the library (washed in the
// group's colors in the app) + a drafted seal with their name + a sticker of their chosen mark + a stock "Scale:" joke.
// Only text and color change per group, so it costs no Anthropic tokens.
import { icon } from "../../public/makeplans/icons.js"
import { paletteOf } from "../../public/makeplans/themes.js"
import chaos from "./chaos.json" with { type: "json" }

const INK = "#1E2420"
const SKETCH = `<filter id="sketch" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2"/></filter>`
const escX = (s: string) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!)
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

type C = { accent: string, accent2: string, bg: string, ink?: string }
/** The group's colors, without asking anyone: their palette, or the one their Mad Libs words make.
 *  Three variations so the 3 versions don't look alike: as chosen, accents swapped, and the dark side. */
export function presetColors(answers: any, i = 0): C {
  const p = paletteOf(answers?.theme || {}), L = p.light, D = p.dark || p.light
  if (i % 3 === 1) return { accent: L.accent2, accent2: L.accent, bg: L.bg, ink: INK }
  if (i % 3 === 2) return { accent: D.accent, accent2: D.accent2, bg: D.bg, ink: D.strong || "#FFFFFF" }
  return { accent: L.accent, accent2: L.accent2, bg: L.bg, ink: INK }
}
// The inside of an icon's <svg>, ready to place in a bigger drawing.
const inner = (name: string, accent: string) => icon(name, { accent }).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")
const mark = (emblem: string, c: C, x: number, y: number, k: number, w = 1.6) =>
  `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="${c.accent}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" color="${c.accent}">${inner(emblem, c.accent2)}</g>`
const groupWords = (name: string, max: number) => {
  let w = String(name || "Our crew").toUpperCase().replace(/\s+/g, " ").trim()
  return w.length > max ? w.slice(0, max - 1).trim() + "…" : w
}

/** Three different seals: 0 round ring, 1 shield with a ribbon, 2 rectangular stamp. */
export function badgeSvg(name: string, emblem: string, c: C, style = 0) {
  const year = new Date().getFullYear(), ink = c.ink || INK
  if (style % 3 === 1) {
    const words = groupWords(name, 26), fs = Math.max(9, Math.min(13, Math.floor(200 / (words.length * 0.95))))
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220"><defs>${SKETCH}</defs>
<path d="M110 14 L186 40 L182 120 Q176 172 110 206 Q44 172 38 120 L34 40 Z" fill="${c.bg}"/>
<g fill="none" stroke="${ink}" filter="url(#sketch)" stroke-linejoin="round"><path d="M110 14 L186 40 L182 120 Q176 172 110 206 Q44 172 38 120 L34 40 Z" stroke-width="3"/><path d="M110 28 L172 50 L169 118 Q164 160 110 190 Q56 160 51 118 L48 50 Z" stroke-width="1.2"/></g>
${mark(emblem, c, 70, 42, 1.65)}
<path d="M14 132 L206 132 L196 148 L206 164 L14 164 L24 148 Z" fill="${c.accent}"/>
<text x="110" y="${148 + fs / 2.6}" font-family="Archivo Black" font-size="${fs}" letter-spacing="1" text-anchor="middle" fill="${c.bg}">${escX(words)}</text>
<text x="110" y="182" font-family="Archivo Black" font-size="10" letter-spacing="3" text-anchor="middle" fill="${ink}">EST. ${year}</text>
</svg>`
  }
  if (style % 3 === 2) {
    const words = groupWords(name, 22), fs = words.length > 16 ? 12 : 15
    const notch = Array.from({ length: 11 }, (_, i) => `<circle cx="${20 + i * 18}" cy="34" r="4" fill="${c.accent}"/><circle cx="${20 + i * 18}" cy="186" r="4" fill="${c.accent}"/>`).join("")
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220"><defs>${SKETCH}</defs>
<rect x="8" y="30" width="204" height="160" rx="6" fill="${c.bg}"/>
<g fill="none" stroke="${ink}" filter="url(#sketch)"><rect x="8" y="30" width="204" height="160" rx="6" stroke-width="3"/><rect x="18" y="46" width="184" height="128" stroke-width="1.2" stroke-dasharray="6 4"/></g>
${notch}
${mark(emblem, c, 28, 66, 1.7)}
<g font-family="Archivo Black" fill="${ink}"><text x="118" y="104" font-size="${fs}">${escX(words.split(" ").slice(0, Math.ceil(words.split(" ").length / 2)).join(" "))}</text>
<text x="118" y="${104 + fs + 4}" font-size="${fs}">${escX(words.split(" ").slice(Math.ceil(words.split(" ").length / 2)).join(" "))}</text>
<text x="118" y="150" font-size="10" letter-spacing="2.5" fill="${c.accent}">EST. ${year}</text></g>
</svg>`
  }
  const words = groupWords(name, 30)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220"><defs>${SKETCH}<path id="ring" d="M110 192A82 82 0 1 1 110.01 192"/></defs>
<circle cx="110" cy="110" r="104" fill="${c.bg}"/>
<g fill="none" stroke="${ink}" filter="url(#sketch)"><circle cx="110" cy="110" r="100" stroke-width="3"/><circle cx="110" cy="110" r="66" stroke-width="1.5"/></g>
<text font-family="Archivo Black" font-size="14" letter-spacing="2.5" fill="${ink}"><textPath href="#ring" startOffset="50%" text-anchor="middle">${escX(words)} · EST. ${year}</textPath></text>
${mark(emblem, c, 62, 62, 2)}
</svg>`
}

const CAPTIONS = [["LET'S", "MAKE PLANS"], ["SEE YOU", "THERE"], ["SAVE", "THE DATE"], ["COUNT", "ME IN"], ["SAME TIME", "NEXT YEAR?"], ["WHO'S", "BRINGING SNACKS"], ["WE'RE", "DOING THIS"], ["BE THERE", "OR ELSE"], ["OUT OF", "OFFICE"]]
/** Three captions, all different, for the 3 versions. */
export function captions(): string[][] { return [...CAPTIONS].sort(() => Math.random() - 0.5).slice(0, 3) }
/** Three different stickers: 0 mark over a caption, 1 round die-cut, 2 tilted label with tape. */
export function stickerSvg(emblem: string, c: C, style = 0, caption?: string[]) {
  const [a, b] = caption || pick(CAPTIONS), ink = c.ink || INK
  if (style % 3 === 1) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 380"><defs>${SKETCH}<path id="arc" d="M50 210A100 100 0 0 0 250 210"/></defs>
<circle cx="150" cy="190" r="140" fill="#FFFFFF"/><circle cx="150" cy="190" r="128" fill="${c.accent}"/>
<circle cx="150" cy="150" r="66" fill="${c.bg}"/>
${mark(emblem, { ...c, accent: c.ink && c.ink !== INK ? c.accent2 : c.accent }, 97, 97, 2.2, 1.8)}
<text font-family="Archivo Black" font-size="21" letter-spacing="1" fill="${c.bg}"><textPath href="#arc" startOffset="50%" text-anchor="middle">${escX(a)} ${escX(b)}</textPath></text>
</svg>`
  }
  if (style % 3 === 2) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 380"><defs>${SKETCH}</defs>
<g transform="rotate(-6 150 190)">
<rect x="34" y="70" width="232" height="250" rx="10" fill="${c.bg}"/>
<rect x="34" y="70" width="232" height="250" rx="10" fill="none" stroke="${ink}" stroke-width="3" filter="url(#sketch)"/>
<rect x="110" y="54" width="80" height="30" fill="${c.accent2}" opacity="0.75"/>
${mark(emblem, c, 78, 96, 3, 1.7)}
<rect x="34" y="250" width="232" height="70" fill="${c.accent}"/>
<g font-family="Archivo Black" text-anchor="middle" fill="${c.bg}"><text x="150" y="281" font-size="22">${escX(a)}</text><text x="150" y="307" font-size="${b.length > 12 ? 17 : 22}">${escX(b)}</text></g>
</g></svg>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 380"><defs>${SKETCH}</defs>
${mark(emblem, c, 42, 30, 4.5, 1.9)}
<g font-family="Archivo Black" text-anchor="middle" fill="${INK}"><text x="150" y="332" font-size="26">${escX(a)}</text><text x="150" y="366" font-size="${b.length > 12 ? 20 : 26}">${escX(b)}</text></g>
</svg>`
}

/** Three covers that don't look alike: each next pick shares the fewest tags (and no name family) with those already picked. */
export function distinctCovers<T extends { key: string, tags?: string[] }>(covers: T[], avoid: Set<string>, n = 3): T[] {
  const pool = [...covers].sort(() => Math.random() - 0.5).sort((x, y) => Number(avoid.has(x.key)) - Number(avoid.has(y.key)))
  const fam = (k: string) => k.split("-")[0]
  const out: T[] = []
  while (out.length < n && out.length < pool.length) {
    let best: T | null = null, bestScore = Infinity
    for (const c of pool) {
      if (out.includes(c)) continue
      const score = out.reduce((m, o) => Math.max(m, (c.tags || []).filter(t => (o.tags || []).includes(t)).length + (fam(c.key) === fam(o.key) ? 3 : 0)), 0) + (avoid.has(c.key) ? 10 : 0)
      if (score < bestScore) { best = c; bestScore = score }
    }
    if (!best) break
    out.push(best)
  }
  return out
}

/** A stock scale joke, with any {thing} filled from the chaos deck. */
export function scaleLine() {
  for (let i = 0; i < 20; i++) {
    const t = pick(chaos.scaleLines as string[])
    const thing = pick(chaos.objects as string[])
    const line = t.replace(/\{things\}/g, `${thing}s`).replace(/\{thing\}/g, thing)
    if (line.length <= 32) return line
  }
  return "1:1 vibes"
}
