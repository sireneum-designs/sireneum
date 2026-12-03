/* ── makeplans-draw-background ──
   Draws one version for a questionnaire run (netlify/makeplans/draw.mts) and stores it in Blobs.
   Started by /api/makeplans/draw with a one-time job id; anything else is ignored. Background functions
   may run up to 15 minutes; a version usually takes 1–3. */
import { getStore } from "@netlify/blobs"
import { drawVersion } from "../makeplans/draw.mts"
import { PALETTES } from "../../public/makeplans/themes.js"

const store = () => getStore({ name: "makeplans", consistency: "strong" })
const env = (k: string): string => (globalThis as any).Netlify?.env?.get(k) ?? process.env[k] ?? ""
// A failed drawing emails Sireneum right away, so it can be looked at while the person carries on.
async function alertFailure(s: any, n: number, error: string) {
  const key = env("RESEND_API_KEY"), from = env("MAKEPLANS_FROM"), to = env("MAKEPLANS_NOTIFY")
  if (!key || !from || !to) return
  const site = env("URL") || "https://sireneum.com"
  await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: to.split(",").map((x: string) => x.trim()), subject: `Drawing failed: ${s.answers?.name || "(unnamed)"} v${n}`,
      text: `${error}\n\nGroup: ${s.answers?.name || "?"} · ${s.answers?.owner?.email || "no email yet"} · code ${s.code} · run ${s.id}\nStatus: ${s.status} (they can keep going and send without a drawing).\n\nAdmin: ${site}/makeplans/admin/  (after fixing, use "Draw a version" on their run)` }),
  }).catch(() => null)
}
const HEX = /^#[0-9a-f]{6}$/i

function colorsFor(theme: any = {}) {
  if (theme.palette === "custom" && theme.colors && [theme.colors.accent, theme.colors.accent2, theme.colors.bg].every((c: string) => HEX.test(c))) return theme.colors
  if (theme.palette === "madlibs") return null
  const p = (PALETTES as any)[theme.palette] || (PALETTES as any).sage
  return { accent: p.light.accent, accent2: p.light.accent2, bg: p.light.bg }
}

export default async (req: Request) => {
  const { id, n, job } = await req.json().catch(() => ({}))
  if (typeof id !== "string" || !/^[a-z0-9]{10,40}$/.test(id)) return
  const key = `subs/${id}.json`
  const load = async () => (await store().get(key, { type: "json" })) as any
  const save = async (patch: Record<string, unknown>) => {
    const s = await load(); const v = s?.versions?.find((x: any) => x.n === n)
    if (!v) return
    Object.assign(v, patch); s.updated = new Date().toISOString()
    await store().setJSON(key, s)
  }
  const s = await load()
  const v = s?.versions?.find((x: any) => x.n === n)
  if (!v || v.job !== job || v.status !== "queued") return
  await save({ status: "drawing", job: null })
  try {
    const pictures: Uint8Array[] = []
    for (let i = 0; i < (s.pictures || 0); i++) {
      const d = await store().get(`pics/${id}/${i}.jpg`, { type: "arrayBuffer" })
      if (d) pictures.push(new Uint8Array(d))
    }
    const earlier = s.versions.filter((x: any) => x.n < n && x.concept).map((x: any) => x.concept)
    // Madlibs groups: once a version picked colors, later versions keep them so the app stays one palette.
    const firstColors = s.versions.find((x: any) => x.n < n && x.colors)?.colors
    const out = await drawVersion(s.answers || {}, {
      colors: colorsFor(s.answers?.theme) || firstColors || null, pictures, earlier,
      onStage: (stage) => save({ status: stage }),
    })
    for (const k of ["scene", "badge", "sticker"] as const) {
      await store().set(`art/${id}/v${n}/${k}.svg`, out.svg[k])
      await store().set(`art/${id}/v${n}/${k}.png`, new Uint8Array(out.png[k]).buffer as ArrayBuffer)
    }
    await save({ status: "done", concept: out.concept, scale: out.scale, colors: out.colors, cards: out.cards, doneAt: new Date().toISOString() })
    // Drawn after they'd already sent it (an admin redraw): use it, unless they'd picked one already.
    const after = await load()
    if (after && after.status !== "draft" && !after.chosen) { after.chosen = n; await store().setJSON(key, after) }
  } catch (e) {
    console.error("draw failed", e)
    const error = String((e as Error)?.message || e).slice(0, 300)
    await save({ status: "failed", error })
    await alertFailure(s, n, error)
  }
}
