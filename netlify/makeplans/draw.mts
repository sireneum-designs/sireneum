/* ── makeplans drawing engine ──
   One "version" = a splash scene, a round badge (also the app icon), a sticker and a title-block joke,
   drawn by Claude as SVG from the group's answers, their pictures and a few random chaos cards.
   Two passes: draw, then look at the rendered result and fix it. Everything is sanitized and rendered here.
   ────────────────────────────────────────────────────────────── */
import chaos from "./chaos.json" with { type: "json" }
import parts from "./parts.json" with { type: "json" }
import { sanitizeSvg, renderPng } from "./art.mts"

export const BOXES = { scene: { w: 400, h: 270 }, badge: { w: 220, h: 220 }, sticker: { w: 300, h: 380 } } as const
const PNG_WIDTH = { scene: 1200, badge: 660, sticker: 600 } as const
type Kind = keyof typeof BOXES

export type Answers = Record<string, any>
export type Drawn = { concept: string, scale: string, colors?: { accent: string, accent2: string, bg: string }, svg: Record<Kind, string>, png: Record<Kind, Uint8Array> }

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
export function dealChaos() {
  return {
    creature: pick(chaos.creatures), object: pick(chaos.objects), weather: pick(chaos.weather),
    motif: pick(chaos.motifs), place: pick(chaos.places), scaleLine: pick(chaos.scaleLines), caption: pick(chaos.captionShapes),
  }
}

const SKETCH = `<filter id="sk" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.4"/></filter>`

function styleGuide(colors: { accent: string, accent2: string, bg: string } | null) {
  const c = colors ? `Colors: ink #1E2420 for most lines; main color ${colors.accent}; accent ${colors.accent2} (use it on ONE element per drawing, as a fill at ~85% opacity or a bold stroke); paper ${colors.bg}.`
    : `Colors: you choose the group's three colors from their words and pictures (return them in "colors"): a main color dark enough for white text, an accent that pops, and a light paper color. Ink #1E2420 for most lines.`
  return `You are the illustrator for Sireneum, a design studio that makes a private planning app for each group of friends or family.
You draw in Sireneum's house style: simple black-and-white architectural drafting, hand-sketched, with color only to call attention.

HOUSE STYLE
- Line drawings, mostly unfilled. Round line caps and joins. Lines may overshoot their corners slightly like a drafter's.
- One or two dashed "hidden" lines, a little hatching under a ground line, maybe one drafting mark (north arrow, dimension line, section tag) when it adds charm.
- ${c}
- Lots of white space. No gradients, no shading, no photo-realism, no drop shadows.
- Put this filter in <defs> and apply filter="url(#sk)" to the main drawing group for the hand-sketched wobble: ${SKETCH}
- Only these SVG elements: g, path, circle, ellipse, rect, line, polyline, polygon, text, tspan, textPath, defs, filter and its fe* primitives, clipPath, use. No images, no <style>, no scripts, no links, no external fonts.
- Lettering: font-family="Archivo Black", uppercase. Keep every letter inside the canvas.

CONTENT RULES
- The group's own words, names, places and pictures come first. The chaos cards are optional seasoning to make it surprising.
- Gentle, specific humor. Nothing mean, crude or about anyone's body.
- No brands, logos, or copyrighted/trademarked characters. If they name one (say, a cartoon bear), evoke the idea with your own original creature instead.
- Never draw real, identifiable people. Figures stay tiny and generic.
- If they uploaded pictures, borrow their mood, composition, motifs and colors; don't trace them.

THE FOUR PIECES
1. scene_svg: viewBox "0 0 400 270". The splash drawing. A wide landscape/vignette about their group and first plan. NO lettering at all. A ground line around y=214, 8–25 elements, everything inside the frame with ~8px margin.
2. badge_svg: viewBox "0 0 220 220". A round emblem, also used as the app icon (it must read at 48px). Start with <circle cx="110" cy="110" r="104" fill="PAPER"/>, a ring at r≈100 (stroke 3) and an inner ring at r≈66. Inside: one bold simple pictogram (stroke 2.5–3). Around it: lettering on a circular <textPath> (define <path id="ring" d="M110 110m-82 0a82 82 0 1 1 164 0a82 82 0 1 1-164 0"/>), font-size 13–16, letter-spacing 2–3; the full text must fit once around (at most ~44 characters including separators like " · ").
3. sticker_svg: viewBox "0 0 300 380". A bold-line sticker (stroke 8–10, main color, no fill except small details) of a character, creature or object that fits the group, above a 2-line caption. Caption lines centered at x=150, baselines y≈332 and y≈366, font-size 24–28, each line at most 15 characters. Characters: big simple shapes, a clear face, no fingers or hands.
4. scale_line: the joke on the drawing sheet's title block after "Scale:", at most 32 characters, e.g. "1 Bigfoot = 2 Big Feet".
Also give "concept": one sentence describing this version's idea.

PARTS KIT (optional): pieces in the house style you can copy into the scene inside <g transform="translate(x y) scale(s)">. Each sits on y=0 and grows upward.
${Object.entries(parts).filter(([k]) => !k.startsWith("_")).map(([k, v]: [string, any]) => `- ${k} (${v.size}): ${v.svg}`).join("\n")}`
}

function brief(a: Answers, cards: ReturnType<typeof dealChaos>, earlier: string[]) {
  const ev = a.firstEvent || {}
  const words = (x: unknown) => (Array.isArray(x) ? x.filter(Boolean).join(" / ") : "") || "(none)"
  return `THE GROUP
- Name: ${a.name || "(unnamed)"}
- Size: ${a.size || "?"} people
- Plans they make: ${(a.types || []).join(", ") || "(not given)"}
- How they want it to feel (their words): ${words(a.feel)}
- Mad-lib words: ${words(a.madlibs)}
- Note about the look: ${a.lookNote || "(none)"}
- First plan: ${ev.title || "(none)"}${ev.start ? `, ${ev.start}${ev.end && ev.end !== ev.start ? ` to ${ev.end}` : ""}` : ""}${ev.where ? `, at/near: ${ev.where}` : ""}
- Pictures attached: ${a.pictures || 0}

CHAOS CARDS (use 0–2 of them)
- creature: ${cards.creature}
- object: ${cards.object}
- weather: ${cards.weather}
- drafting motif: ${cards.motif}
- place: ${cards.place}
- scale-line shape: ${cards.scaleLine}
- caption shape: ${cards.caption}
${earlier.length ? `\nEARLIER VERSIONS (make this one clearly different in idea and composition):\n${earlier.map((c, i) => `- v${i + 1}: ${c}`).join("\n")}` : ""}

Draw all four pieces now. Answer only by calling the deliver_drawings tool, once, with all of them.`
}

const TOOL = {
  name: "deliver_drawings",
  description: "Deliver one complete version of the group's drawings.",
  input_schema: {
    type: "object",
    properties: {
      concept: { type: "string" },
      scene_svg: { type: "string" },
      badge_svg: { type: "string" },
      sticker_svg: { type: "string" },
      scale_line: { type: "string" },
      colors: { type: "object", properties: { accent: { type: "string" }, accent2: { type: "string" }, bg: { type: "string" } } },
    },
    required: ["concept", "scene_svg", "badge_svg", "sticker_svg", "scale_line"],
  },
}

async function claude(system: string, messages: unknown[]) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error("ANTHROPIC_API_KEY isn't set")
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: process.env.MAKEPLANS_MODEL || "claude-opus-5-5",
      max_tokens: 16000,
      system,
      tools: [TOOL],
      // Some models don't allow forcing a tool, so it's requested in the prompt instead.
      tool_choice: { type: "auto" },
      messages,
    }),
    signal: AbortSignal.timeout(300_000),
  })
  const data = await r.json() as any
  if (!r.ok) throw new Error(`Claude API ${r.status}: ${data?.error?.message || "error"}`)
  const use = data.content?.find((b: any) => b.type === "tool_use" && b.name === TOOL.name)
  if (!use) throw new Error(`no drawings returned (stop: ${data.stop_reason})`)
  return { input: use.input as Record<string, any>, id: use.id as string, content: data.content, usage: data.usage }
}

const HEX = /^#[0-9a-f]{6}$/i
async function finish(out: Record<string, any>, colors: Answers["colors"]): Promise<Drawn> {
  const svg = {} as Record<Kind, string>, png = {} as Record<Kind, Uint8Array>
  for (const k of Object.keys(BOXES) as Kind[]) {
    svg[k] = sanitizeSvg(out[`${k}_svg`], BOXES[k])
    png[k] = await renderPng(svg[k], PNG_WIDTH[k])
  }
  const c = out.colors
  return {
    concept: String(out.concept || "").slice(0, 300),
    scale: String(out.scale_line || "1:1").slice(0, 40),
    colors: colors || (c && HEX.test(c.accent) && HEX.test(c.accent2) && HEX.test(c.bg) ? c : undefined),
    svg, png,
  }
}
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64")

/** Draw one version: first pass, then a look-and-fix pass on the rendered pictures. */
export async function drawVersion(a: Answers, opts: { colors: { accent: string, accent2: string, bg: string } | null, pictures: Uint8Array[], earlier: string[], onStage?: (s: string) => Promise<void> }) {
  const cards = dealChaos()
  const system = styleGuide(opts.colors)
  const first = [
    ...opts.pictures.slice(0, 2).map(p => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64(p) } })),
    { type: "text", text: brief(a, cards, opts.earlier) },
  ]
  const one = await claude(system, [{ role: "user", content: first }])
  let draft: Drawn
  try { draft = await finish(one.input, opts.colors) } catch (e) { throw new Error(`first pass unusable: ${(e as Error).message}`) }
  await opts.onStage?.("checking")
  // Look at what actually rendered, then fix.
  const look = [
    { type: "text", text: "Here is how your three drawings rendered (scene, badge, sticker). Check each one like an art director: anything cut off at the edges, lettering that overflows, overlaps or runs off the ring, shapes that don't read as what they're meant to be, clutter, anything off-style or off-brief. Then deliver the corrected full set by calling deliver_drawings again (keep what works; fix what doesn't)." },
    ...(["scene", "badge", "sticker"] as Kind[]).map(k => ({ type: "image", source: { type: "base64", media_type: "image/png", data: b64(draft.png[k]) } })),
  ]
  let final = draft
  try {
    const two = await claude(system, [
      { role: "user", content: first },
      { role: "assistant", content: one.content },
      { role: "user", content: [{ type: "tool_result", tool_use_id: one.id, content: "Rendered." }, ...look] },
    ])
    final = await finish(two.input, opts.colors)
  } catch (e) {
    console.warn("fix pass failed, keeping first pass", e)
  }
  return { ...final, cards }
}
