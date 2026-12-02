/* ── makeplans art: clean and render the drawings the model writes ──
   sanitizeSvg(): keeps only plain drawing elements and attributes, so a drawing can never carry
   scripts, links, outside images or styles. renderPng(): SVG → PNG with resvg (WebAssembly) and the
   bundled lettering font, used for the questionnaire previews, the look-and-fix pass and the app files.
   ────────────────────────────────────────────────────────────── */
import { XMLParser, XMLBuilder } from "fast-xml-parser"
import { initWasm, Resvg } from "@resvg/resvg-wasm"
import { readFile } from "node:fs/promises"
import path from "node:path"

const ELEMENTS = new Set(["svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "text", "tspan", "textPath",
  "defs", "filter", "feTurbulence", "feDisplacementMap", "feGaussianBlur", "feColorMatrix", "feComponentTransfer", "feFuncR", "feFuncG",
  "feFuncB", "feFuncA", "feOffset", "feMerge", "feMergeNode", "feBlend", "feFlood", "feComposite", "clipPath", "mask", "linearGradient",
  "radialGradient", "stop", "use", "pattern", "symbol", "title", "desc"])
const ATTRS = new Set(["id", "class", "viewBox", "width", "height", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "d", "points",
  "transform", "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray",
  "stroke-dashoffset", "stroke-opacity", "stroke-miterlimit", "opacity", "filter", "clip-path", "mask", "font-family", "font-size",
  "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "startOffset", "href", "xlink:href", "offset",
  "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "patternUnits", "patternTransform", "preserveAspectRatio",
  "type", "baseFrequency", "numOctaves", "seed", "scale", "in", "in2", "result", "stdDeviation", "values", "tableValues", "slope",
  "intercept", "amplitude", "exponent", "dx", "dy", "mode", "operator", "k1", "k2", "k3", "k4", "flood-color", "flood-opacity",
  "filterUnits", "primitiveUnits", "color-interpolation-filters", "xChannelSelector", "yChannelSelector", "xmlns", "xmlns:xlink",
  "vector-effect", "paint-order", "visibility", "display", "textLength", "lengthAdjust", "side", "method", "spacing", "rotate"])
// Values that could reach outside the drawing.
const UNSAFE = /javascript:|data:|https?:|\/\/|expression|@import|<|url\(\s*(?!['"]?#)/i

type Node = Record<string, unknown>
const opts = { preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: "", allowBooleanAttributes: true,
  parseTagValue: false, parseAttributeValue: false, trimValues: false, processEntities: true } as const

function clean(nodes: Node[]): Node[] {
  const out: Node[] = []
  for (const n of nodes) {
    if ("#text" in n) { out.push({ "#text": String(n["#text"]).replace(/[<>]/g, "") }); continue }
    const tag = Object.keys(n).find(k => k !== ":@")
    if (!tag || !ELEMENTS.has(tag)) continue
    const attrs = (n[":@"] || {}) as Record<string, string>
    const keep: Record<string, string> = {}
    for (const [k, v] of Object.entries(attrs)) {
      if (!ATTRS.has(k)) continue
      const val = String(v)
      if ((k === "href" || k === "xlink:href") && !/^#[\w-]+$/.test(val)) continue
      if (UNSAFE.test(val)) continue
      keep[k] = val
    }
    const node: Node = { [tag]: clean((n[tag] as Node[]) || []) }
    if (Object.keys(keep).length) node[":@"] = keep
    out.push(node)
  }
  return out
}

/** Returns a safe SVG string, or throws if there's no <svg> root. Forces the given viewBox size when provided. */
export function sanitizeSvg(svg: string, box?: { w: number, h: number }): string {
  const body = String(svg || "").replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/gi, "").trim()
  const tree = new XMLParser(opts).parse(body) as Node[]
  const root = tree.find(n => "svg" in n)
  if (!root) throw new Error("no <svg> in drawing")
  const [svgNode] = clean([root])
  const a = (svgNode[":@"] || {}) as Record<string, string>
  a.xmlns = "http://www.w3.org/2000/svg"
  if (box) { a.viewBox = a.viewBox || `0 0 ${box.w} ${box.h}`; a.width = String(box.w); a.height = String(box.h) }
  svgNode[":@"] = a
  return new XMLBuilder({ ...opts, format: false, suppressEmptyNode: true }).build([svgNode])
}

// ---------- rendering ----------
let ready: Promise<{ font: Uint8Array }> | null = null
async function load(file: string): Promise<Uint8Array> {
  // Local and bundled copies first; otherwise the copy this site serves (public/makeplans/engine/).
  for (const p of [path.join(process.cwd(), "public/makeplans/engine", file), path.join(process.cwd(), "dist/makeplans/engine", file)]) {
    try { return new Uint8Array(await readFile(p)) } catch { /* next */ }
  }
  const base = process.env.URL || process.env.DEPLOY_PRIME_URL || "https://sireneum.com"
  const r = await fetch(`${base}/makeplans/engine/${file}`)
  if (!r.ok) throw new Error(`couldn't load ${file}`)
  return new Uint8Array(await r.arrayBuffer())
}
function engine() {
  return (ready ??= (async () => {
    await initWasm(await load("resvg.wasm"))
    return { font: await load("ArchivoBlack-Regular.ttf") }
  })())
}

/** SVG → PNG bytes, `width` pixels wide, lettering in the bundled font. */
export async function renderPng(svg: string, width: number, background?: string): Promise<Uint8Array> {
  const { font } = await engine()
  const r = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background,
    font: { fontBuffers: [font], defaultFontFamily: "Archivo Black", loadSystemFonts: false },
  })
  const png = r.render().asPng()
  r.free()
  return png
}
