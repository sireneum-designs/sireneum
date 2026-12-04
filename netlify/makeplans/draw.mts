/* ── makeplans drawing engine ──
   After a questionnaire is sent:
   1. planVersions(): one call reads the answers and pictures, sorts the pictures (a real photo of the group or
      their place is shown as-is in the app, never redrawn; anything else is inspiration), picks colors for Mad Libs
      groups, and proposes 3 clearly different directions, each built on ONE idea from a different part of the answers.
   2. drawVersion(): each direction is drawn on its own (in parallel), then looked over and fixed once.
   A "version" = a splash scene, a round badge (also the app icon), a sticker and a title-block joke, as SVG,
   sanitized and rendered here.
   ────────────────────────────────────────────────────────────── */
import chaos from "./chaos.json" with { type: "json" }
import parts from "./parts.json" with { type: "json" }
import { sanitizeSvg, renderPng } from "./art.mts"

export const BOXES = { scene: { w: 400, h: 270 }, badge: { w: 220, h: 220 }, sticker: { w: 300, h: 380 } } as const
const PNG_WIDTH = { scene: 1200, badge: 660, sticker: 600 } as const
type Kind = keyof typeof BOXES

export type Answers = Record<string, any>
export type Direction = { look?: string, lookSpec?: Look, title: string, idea: string, draws_on: string, scene: string, badge: string, sticker: string, caption: string, scale_line: string, seasoning?: string }
export type PictureUse = { index: number, kind: "group_photo" | "place_photo" | "inspiration", focus_x: number, focus_y: number, treatment: "natural" | "tint", note?: string }
export type Plan = { pictures: PictureUse[], cast?: string, cover?: string, newLook?: Record<string, string>, colors?: { accent: string, accent2: string, bg: string }, directions: Direction[] }
export type Drawn = { concept: string, scale: string, colors?: { accent: string, accent2: string, bg: string }, svg: Record<Kind, string>, png: Record<Kind, Uint8Array> }

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
export function dealChaos() {
  return {
    creature: pick(chaos.creatures), object: pick(chaos.objects), weather: pick(chaos.weather),
    motif: pick(chaos.motifs), place: pick(chaos.places), scaleLine: pick(chaos.scaleLines), caption: pick(chaos.captionShapes),
  }
}

const SKETCH = `<filter id="sk" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.4"/></filter>`

/** Visual looks. Each direction gets a different one, so the three versions don't read as the same thing redrawn. */
/** A visual look. The catalogue lives in the makeplans store (looks/catalog.json) and grows; these are the seeds. */
export type Look = { name: string, style: string, badge: string, sticker: string, sketch: boolean }
export type LookEntry = Look & { key: string, status: "active" | "proposed" | "retired", source: string, added: string, note?: string }
export const LOOKS: Record<string, Look> = {
  drafting: {
    name: "Architect's drafting",
    style: `Simple black-and-white architectural drafting, hand-sketched, color only to call attention. Line drawings, mostly unfilled; round caps and joins; lines overshoot corners slightly. One or two dashed "hidden" lines, a little hatching under a ground line, maybe one drafting mark (north arrow, dimension line, section tag). Ink #1E2420 for most lines; the accent on ONE element per drawing. Lots of white space.`,
    badge: `A round drafting seal: <circle cx="110" cy="110" r="104" fill="PAPER"/>, a ring at r≈100 (stroke 3) and an inner ring at r≈66. Inside: one bold simple line pictogram (stroke 2.5–3). Around it: lettering on a circular <textPath> (define <path id="ring" d="M110 110m-82 0a82 82 0 1 1 164 0a82 82 0 1 1-164 0"/>), font-size 13–16, letter-spacing 2–3, at most ~44 characters.`,
    sticker: `A bold-line drawing (stroke 8–10, main color, no fill except small details).`,
    sketch: true,
  },
  poster: {
    name: "Screen-printed travel poster",
    style: `A flat screen-print poster: big solid shapes of flat color, NO outlines, bold silhouettes, strong figure-ground, layered bands for land/sky/water. Use the main color and paper for most of the area and the accent for one bright thing (a sun, a door, a sign). Graphic and confident, nothing sketchy.`,
    badge: `A rounded-square tile filling the canvas (<rect x="6" y="6" width="208" height="208" rx="40" fill="MAIN"/>), one big flat silhouette pictogram in paper color, and ONE short word (at most 10 letters) in straight paper-colored lettering near the bottom. No rings, no curved text.`,
    sticker: `A solid filled silhouette in the main color with paper-colored details, inside a thick paper-colored die-cut border (a wide stroke around the shape). No ink outlines.`,
    sketch: false,
  },
  doodle: {
    name: "Notebook doodle",
    style: `Loose felt-marker doodles from the margin of a notebook: wobbly uneven lines of varied weight, imperfect circles, little stars, squiggles, hearts and motion lines, scribbled color fills that don't stay inside the lines. Cheerful and a bit messy, like a friend drew it.`,
    badge: `A hand-drawn wobbly blob or lopsided circle filled with the accent color, a chunky doodle pictogram on it in ink, and a short word or two (at most 12 letters) written straight across, slightly tilted. No rings, no text on a path.`,
    sticker: `A chunky doodle with uneven ink outline (stroke 6–9) and a loose scribbled color fill offset from the outline.`,
    sketch: true,
  },
  patch: {
    name: "Retro camp patch",
    style: `A vintage embroidered camp patch / scout badge: solid flat fills, a thick solid border with a dashed "stitched" line just inside it, a ribbon banner for lettering, simple bold symbols (mountains, stars, flags, tents, sun rays). Limited colors, chunky shapes, nostalgic.`,
    badge: `A shield, crest or pennant shape (not a circle) with a thick border and dashed stitch line, a simple symbol in the middle, and a ribbon banner across the bottom with a short word (at most 12 letters).`,
    sticker: `An enamel-pin style object or character: thick ink outline (stroke 7–9), flat color fills, one small white highlight.`,
    sketch: false,
  },
  geometric: {
    name: "Mid-century geometric",
    style: `Bauhaus / mid-century modern geometry: everything built only from circles, half-circles, quarter-circles, triangles and rectangles, in flat color, no outlines, overlapping and balanced. Characters and places are assembled from shapes. Bold, tidy, playful.`,
    badge: `A square or circle tile built from overlapping flat geometric shapes that form one clear symbol. No lettering, or one short word (at most 8 letters) set straight.`,
    sticker: `A character or object assembled from flat geometric shapes, no outlines.`,
    sketch: false,
  },
  pixel: {
    name: "8-bit pixel art",
    style: `Retro 8-bit video game pixel art: everything drawn from square <rect>s on a strict grid (10px cells in the scene, 10px in the badge, 12px in the sticker), crisp edges, no curves, no outlines thinner than a cell, a limited palette of the given colors plus ink.`,
    badge: `A pixel-art icon inside a pixel-stepped rounded-square frame, with one short word (at most 8 letters) in blocky lettering. No curved text.`,
    sticker: `A pixel-art character or object (12px cells) with a 1-cell ink outline.`,
    sketch: false,
  },
  // From Sireneum's own image collection (Dec 2026).
  sunbaked: {
    name: "Sun-baked modernism",
    style: `Painted flat planes of sunlit plaster: terracotta, burnt orange, cream and a deep blue sky, crisp hard-edged shadows, arches, stairs and simple walls, one tree or plant as the living thing. No outlines; quiet, warm, late-afternoon light. Built from big flat shapes with a slightly chalky texture (an feTurbulence grain at low opacity is fine).`,
    badge: `A rounded-square tile of flat color planes: an arch or doorway shape cut into a sunlit wall with a hard shadow and a small tree, and one short word (at most 10 letters) in straight lettering on the wall.`,
    sticker: `The character or object as flat sunlit shapes with one hard-edged shadow side, no outlines, on a small patch of ground.`,
    sketch: false,
  },
  inkwash: {
    name: "Ink and watercolor sketch",
    style: `A quick architect's ink sketch with loose, confident lines that overshoot, plus a few bright watercolor splashes (blobs of the main and accent colors at 60–80% opacity, edges irregular) that don't stay inside the lines. Mostly white paper; lively and light.`,
    badge: `A loose ink circle or square drawn in one stroke with a gap, a simple sketched pictogram inside, one watercolor splash behind it, and a short word (at most 12 letters) hand-lettered straight across.`,
    sticker: `A loose ink drawing (stroke 4–6) with a watercolor blob of color behind it, slightly offset.`,
    sketch: true,
  },
  etching: {
    name: "Pen-and-ink etching",
    style: `Black-and-white engraving like an old book plate: fine parallel hatching and cross-hatching for shade, many thin lines, strong light and shadow, detailed but orderly. Ink #1E2420 on paper; at most one small accent of color. Storybook and timeless.`,
    badge: `An oval or circular engraved medallion with a double rule border, a hatched pictogram inside, and lettering in a straight ribbon or on a circular path.`,
    sticker: `A hatched ink engraving of the character or object (thin lines, hatching for shadow), no color fill except one accent detail.`,
    sketch: false,
  },
  woodblock: {
    name: "Woodblock collage",
    style: `A layered woodblock-print collage: flat layers of mountains, hills, water bands and clouds with soft paper edges, stylized waves and blossoms, a big round sun or moon; gentle pinks, muted greens, ink blues and cream, using the given colors. Calm and decorative, like torn and printed papers layered together.`,
    badge: `A square cartouche with a printed border, layered flat hills and a round sun inside, and one short word (at most 10 letters) in a vertical or straight label block.`,
    sticker: `The character or object as flat printed shapes with a thin ink keyline and a few decorative pattern details (waves, dots).`,
    sketch: false,
  },
  mapmosaic: {
    name: "Map mosaic",
    style: `A city or route map made as a collage: a grid of small paper squares and rectangles in muted neutrals with patches of the main and accent colors, thin white streets, one or two bold curving ribbons for a river, highway or route, and a few dots for places. Abstract, crafty, from above.`,
    badge: `A square of map mosaic (a street grid of small blocks) with one bold route ribbon and a pin or star where they meet; one short word (at most 8 letters) on a paper label.`,
    sticker: `The object or character cut from map-mosaic paper (filled with small colored blocks and street lines) with a thick paper-white border.`,
    sketch: false,
  },
  marbled: {
    name: "Marbled swirl",
    style: `Liquid marbling: bold flowing bands of color swirling around each other like oil on water or marbled paper, ringed by thin contrasting lines, inside simple big shapes (a planet, a hill, a balloon). Playful, cosmic, festive. Build swirls from smooth overlapping paths; no noise filters.`,
    badge: `A circle filled with marbled swirl bands in the given colors, a thin ring around it, and one short word (at most 8 letters) in straight lettering on a band.`,
    sticker: `The character or object filled with marbled swirls, with a thick ink outline (stroke 6–8).`,
    sketch: false,
  },
  papercut: {
    name: "Paper-cut collage",
    style: `Cut and torn paper collage: shapes with slightly ragged edges in layered earthy tones (moss, rust, gold, cream) and the given colors, small offset shadows under each layer, repeated forms in a row (trees, houses, tents). Crafty, warm, handmade.`,
    badge: `A torn-paper square or circle with layered cut-paper shapes forming one symbol and a short word (at most 10 letters) on a strip of paper tape.`,
    sticker: `The character or object built from 3–5 layered cut-paper pieces with small offset shadows.`,
    sketch: true,
  },
  vignette: {
    name: "World in a bubble",
    style: `A small world held inside a circle or glass sphere: a monochrome ink landscape (lake, pines, cactus, mountains, moon, birds) contained in a round vignette with a soft highlight arc, floating on reflective water or white space. Mostly black and white, quiet and dreamy; one accent color at most.`,
    badge: `A circle containing a tiny monochrome landscape (one tree or cactus, water, a moon), a glassy highlight arc, and lettering on a circular path outside it.`,
    sticker: `The character or object inside a clear bubble with a highlight arc and a reflection below.`,
    sketch: false,
  },
}
export const seedLooks = (): LookEntry[] => Object.entries(LOOKS).map(([key, l]) => ({ key, ...l, status: "active", source: "seed", added: "2026-12-03" }))
const lookOf = (d?: Direction) => d?.lookSpec || LOOKS[d?.look || ""] || LOOKS.drafting
/** Keeps the three looks different even if the plan repeated or invented one: repeats get a dealt look not yet used. */
function distinctLooks(dirs: Direction[], dealt: LookEntry[]) {
  const taken = new Set<string>(), byKey = new Map(dealt.map(l => [l.key, l]))
  const keep = dirs.map(d => (byKey.has(d.look || "") && !taken.has(d.look!) ? (taken.add(d.look!), true) : false))
  const spare = dealt.filter(l => !taken.has(l.key))
  return dirs.map((d, i) => {
    const l = keep[i] ? byKey.get(d.look!)! : spare.shift()!
    const { key, status, source, added, note, ...spec } = l
    return { ...d, look: key, lookSpec: spec }
  })
}
/** Deals 3 different active looks. Favors looks organizers pick more often, while new or rarely shown ones still get turns. */
export function dealLooks(catalog: LookEntry[], stats: Record<string, { shown: number, picked: number }> = {}): LookEntry[] {
  const pool = catalog.filter(l => l.status === "active")
  const weight = (l: LookEntry) => { const st = stats[l.key] || { shown: 0, picked: 0 }; return st.shown < 3 ? 1 : 0.2 + (2 * (st.picked + 1)) / (st.shown + 2) }
  const out: LookEntry[] = []
  while (out.length < 3 && pool.length) {
    const total = pool.reduce((t, l) => t + weight(l), 0)
    let r = Math.random() * total, i = 0
    while (i < pool.length - 1 && (r -= weight(pool[i])) > 0) i++
    out.push(pool.splice(i, 1)[0])
  }
  for (const l of seedLooks()) if (out.length < 3 && !out.some(x => x.key === l.key)) out.push(l)
  return out
}

function styleGuide(colors: { accent: string, accent2: string, bg: string } | null, d?: Direction) {
  const L = lookOf(d)
  const partsKit = (d?.look || "drafting") === "drafting" ? `PARTS KIT (optional): pieces in the house style you can copy into the scene inside <g transform="translate(x y) scale(s)">. Each sits on y=0 and grows upward.
${Object.entries(parts).filter(([k]) => !k.startsWith("_")).map(([k, v]: [string, any]) => `- ${k} (${v.size}): ${v.svg}`).join("\n")}` : ""
  const c = colors ? `Palette (use only these, plus white): ink #1E2420, main color ${colors.accent}, accent ${colors.accent2}, paper ${colors.bg}. How much of each to use comes from the look.`
    : `Palette: you choose the group's three colors from their words and pictures (return them in "colors"): a main color dark enough for white text, an accent that pops, and a light paper color; plus ink #1E2420.`
  return `You are the illustrator for Sireneum, a design studio that makes a private planning app for each group of friends or family.
This version's look is "${L.name}". All four pieces must clearly be in this look, not a generic line drawing.

THE LOOK: ${L.name}
- ${L.style}
- ${c}
- No gradients, no photo-realism, no drop shadows.
${L.sketch ? `- Put this filter in <defs> and apply filter="url(#sk)" to the main drawing group for a hand-drawn wobble: ${SKETCH}` : `- Crisp shapes: no sketch filter.`}
- Only these SVG elements: g, path, circle, ellipse, rect, line, polyline, polygon, text, tspan, textPath, defs, filter and its fe* primitives, clipPath, pattern, symbol, use.
- Keep each piece compact: at most about 150 elements and 12,000 characters. Texture (hatching, dots, grain, mosaic, marbling bands) is defined ONCE as a <pattern> or <symbol> and reused with fill="url(#id)" or <use>; never hundreds of separate strokes. All four pieces must fit in one answer. No images, no <style>, no scripts, no links, no external fonts.
- Lettering: font-family="Archivo Black", uppercase. Keep every letter inside the canvas.

CONTENT RULES
- Draw ONLY the direction you're given: one clear idea, simply composed. Don't add other things from their answers.
- Gentle, specific humor. Nothing mean, crude or about anyone's body.
- No brands, logos, or copyrighted/trademarked characters. If they name one (say, a cartoon bear), evoke the idea with your own original creature instead.
- Never draw real, identifiable people. Figures stay generic: stick figures, schematic or abstract markers.
- Pictures you're shown are inspiration only: borrow mood, motifs and colors. Never trace, copy or recreate a picture, its characters or its text. Real photos of the group aren't shown to you; you may get a head count ("the cast") to draw as stick figures or schematic markers, never as likenesses.

THE FOUR PIECES
1. scene_svg: viewBox "0 0 400 270". The splash drawing. A wide landscape/vignette about their group and first plan. NO lettering at all. A ground line around y=214, 8–25 elements, everything inside the frame with ~8px margin.
2. badge_svg: viewBox "0 0 220 220". The group's emblem, also used as the app icon, so it must read at 48px and fill most of the canvas. ${L.badge.replace("MAIN", colors?.accent || "the main color").replace("PAPER", colors?.bg || "the paper color")}
3. sticker_svg: viewBox "0 0 300 380". A sticker of a character, creature or object that fits the group, above a 2-line caption. ${L.sticker} Caption lines centered at x=150, baselines y≈332 and y≈366, font-size 24–28, each line at most 15 characters. Characters: big simple shapes, a clear face, no fingers or hands.
4. scale_line: the joke on the drawing sheet's title block after "Scale:", at most 32 characters, e.g. "1 Bigfoot = 2 Big Feet".
Also give "concept": one sentence describing what you drew.

${partsKit}`
}

function groupFacts(a: Answers) {
  const ev = a.firstEvent || {}
  const words = (x: unknown) => (Array.isArray(x) ? x.filter(Boolean).join(" / ") : "") || "(none)"
  return `- Name: ${a.name || "(unnamed)"}
- Size: ${a.size || "?"} people
- How they want it to feel (their words): ${words(a.feel)}
- Mad-lib words: ${words(a.madlibs)}
- Note about the look: ${a.lookNote || "(none)"}
- First plan: ${ev.title || "(none)"}${ev.start ? `, ${ev.start}${ev.end && ev.end !== ev.start ? ` to ${ev.end}` : ""}` : ", dates TBD"}${ev.where ? `, at/near: ${ev.where}` : ", place TBD"}`
}

function brief(a: Answers, d: Direction, cast?: string) {
  return `THE GROUP (for context only)
${groupFacts(a)}${cast ? `\n- The cast (from their group photo; use only if the direction calls for it, as stick figures or schematic markers): ${cast}` : ""}

YOUR DIRECTION: "${d.title}" (look: ${lookOf(d).name})
- The one idea: ${d.idea}
- Scene: ${d.scene}
- Badge pictogram: ${d.badge}
- Sticker: ${d.sticker}
- Sticker caption (2 lines, exactly): ${d.caption}
- Scale line (exactly): ${d.scale_line}${d.seasoning ? `\n- A small surprise to tuck in, if it fits: ${d.seasoning}` : ""}

Draw this direction and nothing else. Answer only by calling the deliver_drawings tool, once, with all four pieces.`
}

const PLAN_TOOL = {
  name: "plan_versions",
  description: "Sort the pictures and propose three different drawing directions.",
  input_schema: {
    type: "object",
    properties: {
      pictures: { type: "array", items: { type: "object", properties: {
        index: { type: "integer" },
        kind: { type: "string", enum: ["group_photo", "place_photo", "inspiration"] },
        focus_x: { type: "number", description: "0–1, the horizontal center of what matters (faces, the place)" },
        focus_y: { type: "number", description: "0–1, the vertical center of what matters" },
        treatment: { type: "string", enum: ["natural", "tint"] },
        note: { type: "string" },
      }, required: ["index", "kind", "focus_x", "focus_y", "treatment"] } },
      cast: { type: "string", description: "Who is in the group photo, as counts by broad kind only, e.g. '3 adults, 2 kids, 1 dog'. Empty if there is no group photo." },
      colors: { type: "object", properties: { accent: { type: "string" }, accent2: { type: "string" }, bg: { type: "string" } } },
      directions: { type: "array", minItems: 3, maxItems: 3, items: { type: "object", properties: {
        look: { type: "string" }, title: { type: "string" }, idea: { type: "string" }, draws_on: { type: "string" },
        scene: { type: "string" }, badge: { type: "string" }, sticker: { type: "string" },
        caption: { type: "string" }, scale_line: { type: "string" }, seasoning: { type: "string" },
      }, required: ["look", "title", "idea", "draws_on", "scene", "badge", "sticker", "caption", "scale_line"] } },
      cover: { type: "string", description: "Only when they gave no group or place photo: the key of the cover picture from the library that suits them best, or 'none'." },
      new_look: { type: "object", description: "Optional: a look that isn't in the catalogue and would suit groups like this one. Saved for Sireneum to review; not used now.", properties: {
        key: { type: "string" }, name: { type: "string" }, style: { type: "string" }, badge: { type: "string" }, sticker: { type: "string" }, why: { type: "string" },
      } },
    },
    required: ["pictures", "directions"],
  },
}

export type CoverEntry = { key: string, title: string, description: string, tags: string[] }
function planGuide(needColors: boolean, cards: ReturnType<typeof dealChaos>[], looks: LookEntry[], catalog: LookEntry[], covers: CoverEntry[]) {
  return `You are the art director for Sireneum, a design studio that makes a private planning app for each group of friends or family.
Every app gets a set of drawings (a cover scene, an emblem that is also the app icon, and a sticker). The group sees three versions and picks one, so the three must look and feel TOTALLY different, as if from three different designers. An illustrator will draw each direction you write, one at a time.

YOUR JOB
1. Sort their pictures (numbered from 0 in the order shown):
   - group_photo: a real photo of their people. It will be shown in the app as-is, framed on the cover. Never ask for it to be redrawn or for anyone in it to be portrayed. Do write the "cast": how many people (and pets) by broad kind only (adults, kids, babies, dogs…), nothing about faces, looks, skin, hair, clothes or anything else that tells who they are.
   - place_photo: a real photo of where they go or stay. Also shown as-is.
   - inspiration: anything else (illustrations, moods, colors). Only feeds the drawings.
   For photos, give the focus point (faces, or the heart of the place) as fractions, and the treatment: "natural" when the photo's own colors are good, "tint" (wash it in the group's two colors) when it would clash with the app's look.
2. ${needColors ? `Pick the group's colors from their words and inspiration ("colors"): a main color dark enough for white text, an accent that pops, a light paper color (hex).` : `Colors are already chosen; leave "colors" out.`}
   A direction MAY use the cast in an abstract way: the right number of stick figures, schematic markers, a little diagram of the crew, never likenesses.
3. Propose THREE directions, one in each of these looks (field "look"; use each exactly once, matching each look to the idea it suits best):
${looks.map(l => `     - ${l.key}: ${l.name}. ${l.style}`).join("\n")}
   The directions must differ in look, mood, subject, setting and main character/object, not just in arrangement:
   - Each is built on ONE main idea, taken from a DIFFERENT part of their answers (one feel line, one mad-lib word, their name, their first plan, an inspiration picture). Say which in "draws_on".
   - Never combine everything into one. Simple and specific beats clever and crowded.
   - The three must differ in subject, setting and main character/object, not just in arrangement.
   - For each: a scene (a wide vignette, no lettering), a badge pictogram (one bold simple shape that reads at 48px), a sticker subject (a character, creature or object with a simple face if it has one), a 2-line sticker caption (uppercase, each line at most 15 characters), and a scale-line joke for the title block (at most 32 characters, like "1 Bigfoot = 2 Big Feet").
   - Gentle, specific humor; nothing mean or about anyone's body; no brands or copyrighted characters (evoke an original one instead); no real identifiable people.
   - Optionally give each direction one small "seasoning" from these random cards, only if it fits; otherwise leave it out:
${cards.map((c, i) => `     direction ${i + 1}: ${c.creature} · ${c.object} · ${c.weather} · ${c.motif}`).join("\n")}
${covers.length ? `
4. Cover picture: if they gave NO group or place photo, pick the library picture whose mood and setting suit them best ("cover": its key), or "none" if nothing fits. It is shown as-is on the cover, washed in their colors.
${covers.map(c => `     - ${c.key}: ${c.title}. ${c.description}${c.tags.length ? ` [${c.tags.join(", ")}]` : ""}`).join("\n")}` : ""}

NEW LOOKS (optional): the catalogue of looks grows over time. Current looks: ${catalog.filter(l => l.status !== "retired").map(l => l.name).join("; ")}.
If this group made you think of a distinctly different look that would delight groups like them (a visual style, not a subject), describe it in "new_look" the same way the looks above are described (style, badge format that works as an app icon at 48px, sticker format) with a short "why". It is saved for Sireneum to review. Leave it out unless it is genuinely new and good.

Answer only by calling plan_versions.`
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
    },
    required: ["concept", "scene_svg", "badge_svg", "sticker_svg", "scale_line"],
  },
}

/** Token counts from one API call, kept so each run can show what it cost. */
export type Usage = { model: string, step: string, input: number, output: number, cacheRead: number, cacheWrite: number, at: string }
export const MODEL = () => process.env.MAKEPLANS_MODEL || "claude-sonnet-5-5"
async function claude(system: string, messages: unknown[], tool: { name: string } = TOOL, step = "draw", log?: Usage[]) {
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error("ANTHROPIC_API_KEY isn't set")
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      // Faster model by default: the most capable one overcomplicated the drawings. MAKEPLANS_MODEL overrides.
      model: MODEL(),
      max_tokens: 24000,
      system,
      tools: [tool],
      // Some models don't allow forcing a tool, so it's requested in the prompt instead.
      tool_choice: { type: "auto" },
      messages,
    }),
    signal: AbortSignal.timeout(300_000),
  })
  const data = await r.json() as any
  const u = data?.usage
  if (u && log) log.push({ model: data.model || MODEL(), step, input: u.input_tokens || 0, output: u.output_tokens || 0,
    cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0, at: new Date().toISOString() })
  if (!r.ok) throw new Error(`Claude API ${r.status}: ${data?.error?.message || "error"}`)
  const use = data.content?.find((b: any) => b.type === "tool_use" && b.name === tool.name)
  if (!use) throw new Error(`no ${tool.name} answer (stop: ${data.stop_reason})`)
  return { input: use.input as Record<string, any>, id: use.id as string, content: data.content, usage: data.usage }
}

const HEX = /^#[0-9a-f]{6}$/i
async function finish(out: Record<string, any>, colors: Answers["colors"]): Promise<Drawn> {
  const svg = {} as Record<Kind, string>, png = {} as Record<Kind, Uint8Array>
  for (const k of Object.keys(BOXES) as Kind[]) {
    try { svg[k] = sanitizeSvg(out[`${k}_svg`], BOXES[k]) } catch (e) { throw new Error(`${k}: ${(e as Error).message}`) }
    png[k] = await renderPng(svg[k], PNG_WIDTH[k])
  }
  return {
    concept: String(out.concept || "").slice(0, 300),
    scale: String(out.scale_line || "1:1").slice(0, 40),
    colors: colors || undefined,
    svg, png,
  }
}
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64")

const clamp01 = (n: unknown, d = 0.5) => (typeof n === "number" && n >= 0 && n <= 1 ? n : d)
/** Sort the pictures and pick 3 directions (and colors, when the group asked us to choose). */
export async function planVersions(a: Answers, opts: { pictures: Uint8Array[], needColors: boolean, usage?: Usage[], catalog?: LookEntry[], stats?: Record<string, { shown: number, picked: number }>, covers?: CoverEntry[] }): Promise<Plan> {
  const catalog = opts.catalog?.length ? opts.catalog : seedLooks()
  const cards = [dealChaos(), dealChaos(), dealChaos()], looks = dealLooks(catalog, opts.stats)
  const content = [
    ...opts.pictures.slice(0, 2).map(p => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64(p) } })),
    { type: "text", text: `THE GROUP\n${groupFacts(a)}\n- Pictures attached: ${opts.pictures.length} (shown above, numbered from 0)` },
  ]
  const usage = opts.usage || []
  const out = (await claude(planGuide(opts.needColors, cards, looks, catalog, opts.covers || []), [{ role: "user", content }], PLAN_TOOL, "plan", usage)).input
  const dirs = Array.isArray(out.directions) ? out.directions.slice(0, 3) : []
  if (dirs.length < 3) throw new Error(`the plan had ${dirs.length} directions, not 3`)
  const c = out.colors
  return {
    pictures: (Array.isArray(out.pictures) ? out.pictures : []).filter((p: any) => Number.isInteger(p.index) && p.index < opts.pictures.length)
      .map((p: any) => ({ index: p.index, kind: ["group_photo", "place_photo"].includes(p.kind) ? p.kind : "inspiration",
        focus_x: clamp01(p.focus_x), focus_y: clamp01(p.focus_y, 0.4), treatment: p.treatment === "tint" ? "tint" : "natural", note: String(p.note || "").slice(0, 200) })),
    cast: String(out.cast || "").slice(0, 120) || undefined,
    cover: (opts.covers || []).some(c => c.key === out.cover) ? out.cover : undefined,
    newLook: out.new_look?.name && out.new_look?.style ? Object.fromEntries(["key", "name", "style", "badge", "sticker", "why"].map(k => [k, String(out.new_look[k] || "").slice(0, 700)])) : undefined,
    colors: c && HEX.test(c.accent) && HEX.test(c.accent2) && HEX.test(c.bg) ? c : undefined,
    directions: distinctLooks(dirs.map((d: any) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v ?? "").slice(0, 600)])) as Direction), looks),
  }
}

/** Draw one direction: first pass, then a look-and-fix pass on the rendered pictures. Inspiration pictures only. */
export async function drawVersion(a: Answers, opts: { direction: Direction, colors: { accent: string, accent2: string, bg: string } | null, pictures: Uint8Array[], cast?: string, usage?: Usage[], onStage?: (s: string) => Promise<void> }) {
  const system = styleGuide(opts.colors, opts.direction)
  const first = [
    ...opts.pictures.slice(0, 2).map(p => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64(p) } })),
    { type: "text", text: brief(a, opts.direction, opts.cast) },
  ]
  const usage = opts.usage || []
  // If the answer ran out of room (too much detail), try once more asking for a simpler set.
  let one
  try { one = await claude(system, [{ role: "user", content: first }], TOOL, "first pass", usage) } catch (e) {
    if (!/max_tokens|no deliver_drawings/.test(String((e as Error).message))) throw e
    first.push({ type: "text", text: "Your last attempt ran out of room before finishing. Keep every piece much simpler this time: at most about 80 elements each, texture only as one <pattern> reused, short paths." } as any)
    one = await claude(system, [{ role: "user", content: first }], TOOL, "first pass (simpler)", usage)
  }
  let draft: Drawn
  try { draft = await finish(one.input, opts.colors) } catch (e) {
    // One retry: say what was wrong (usually a piece came back empty or cut off) and ask for the full set again.
    const why = (e as Error).message
    one = await claude(system, [
      { role: "user", content: first },
      { role: "assistant", content: one.content },
      { role: "user", content: [{ type: "tool_result", tool_use_id: one.id, is_error: true, content: `That set couldn't be used (${why}). Send all four pieces again, each a complete <svg>…</svg>, kept simple enough to finish.` }] },
    ], TOOL, "first pass retry", usage)
    try { draft = await finish(one.input, opts.colors) } catch (e2) { throw new Error(`first pass unusable twice: ${(e2 as Error).message} (first try: ${why})`) }
  }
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
    ], TOOL, "fix pass", usage)
    final = await finish(two.input, opts.colors)
  } catch (e) {
    console.warn("fix pass failed, keeping first pass", e)
  }
  return { ...final, scale: opts.direction.scale_line ? opts.direction.scale_line.slice(0, 40) : final.scale }
}
