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

/** The group's colors, without asking anyone: their palette, or the one their Mad Libs words make. */
export function presetColors(answers: any) {
  const side = paletteOf(answers?.theme || {}).light
  return { accent: side.accent, accent2: side.accent2, bg: side.bg }
}
// The inside of an icon's <svg>, ready to place in a bigger drawing.
const inner = (name: string, accent: string) => icon(name, { accent }).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")

export function badgeSvg(name: string, emblem: string, c: { accent: string, accent2: string, bg: string }) {
  const year = new Date().getFullYear()
  let words = String(name || "Our crew").toUpperCase().replace(/\s+/g, " ").trim()
  if (words.length > 30) words = words.slice(0, 29).trim() + "…"
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220"><defs>${SKETCH}<path id="ring" d="M110 192A82 82 0 1 1 110.01 192"/></defs>
<circle cx="110" cy="110" r="104" fill="${c.bg}"/>
<g fill="none" stroke="${INK}" filter="url(#sketch)"><circle cx="110" cy="110" r="100" stroke-width="3"/><circle cx="110" cy="110" r="66" stroke-width="1.5"/></g>
<text font-family="Archivo Black" font-size="14" letter-spacing="2.5" fill="${INK}"><textPath href="#ring" startOffset="50%" text-anchor="middle">${escX(words)} · EST. ${year}</textPath></text>
<g transform="translate(62 62) scale(2)" fill="none" stroke="${c.accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" color="${c.accent}">${inner(emblem, c.accent2)}</g>
</svg>`
}

const CAPTIONS = [["LET'S", "MAKE PLANS"], ["SEE YOU", "THERE"], ["SAVE", "THE DATE"], ["COUNT", "ME IN"], ["SAME TIME", "NEXT YEAR?"], ["WHO'S", "BRINGING SNACKS"]]
export function stickerSvg(emblem: string, c: { accent: string, accent2: string, bg: string }) {
  const [a, b] = pick(CAPTIONS)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 380"><defs>${SKETCH}</defs>
<g transform="translate(42 30) scale(4.5)" fill="none" stroke="${c.accent}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" color="${c.accent}">${inner(emblem, c.accent2)}</g>
<g font-family="Archivo Black" text-anchor="middle" fill="${INK}"><text x="150" y="332" font-size="26">${escX(a)}</text><text x="150" y="366" font-size="${b.length > 12 ? 20 : 26}">${escX(b)}</text></g>
</svg>`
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
