/* ── makeplans-draw-background ──
   Runs after a questionnaire is sent (netlify/makeplans/draw.mts):
   • { id, job, mode: "plan" }  sort the pictures and plan 3 directions, then start one drawing job per direction;
   • { id, n, job }             draw version n from its direction.
   Each job carries a one-time id stored on the run; anything else is ignored. Background functions may run up to
   15 minutes; a plan takes under a minute and a drawing 1–3. When every version has finished (or failed), Sireneum
   gets one email with the review & launch link. Any failure emails Sireneum right away. */
import { getStore } from "@netlify/blobs"
import { planVersions, drawVersion, type Usage } from "../makeplans/draw.mts"
import { recordCost, type CostEntry } from "../makeplans/cost.mts"
import { getLooks, getLookStats, countLook, proposeLook, getCovers } from "../makeplans/library.mts"
import { notifySireneum } from "../makeplans/mail.mts"
import { presetColors, badgeSvg, stickerSvg, scaleLine, captions, distinctCovers } from "../makeplans/preset.mts"
import { sanitizeSvg, renderPng } from "../makeplans/art.mts"
import { BOXES } from "../makeplans/draw.mts"
import { PALETTES } from "../../public/makeplans/themes.js"

const store = () => getStore({ name: "makeplans", consistency: "strong" })
const HEX = /^#[0-9a-f]{6}$/i
const FALLBACK = { accent: "#3E5C4A", accent2: "#D9662B", bg: "#F6F2EA" }
const rand = (n = 24) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("")

// The group's colors: their custom ones, a standard palette, or (Mad Libs) the ones the plan picked.
function colorsFor(s: any) {
  const theme = s.answers?.theme || {}
  if (theme.palette === "custom" && theme.colors && [theme.colors.accent, theme.colors.accent2, theme.colors.bg].every((c: string) => HEX.test(c))) return theme.colors
  if (theme.palette === "madlibs") return s.plan?.colors || FALLBACK
  const p = (PALETTES as any)[theme.palette] || (PALETTES as any).sage
  return { accent: p.light.accent, accent2: p.light.accent2, bg: p.light.bg }
}
const finished = (v: any) => v.status === "done" || v.status === "failed"

export default async (req: Request) => {
  const body = await req.json().catch(() => ({}))
  const { id, n, job, mode } = body
  if (typeof id !== "string" || !/^[a-z0-9]{10,40}$/.test(id)) return
  // Cost ledger for this job: tokens, this function's run time, emails sent.
  const t0 = Date.now(), usage: Usage[] = [], extra: CostEntry[] = []
  const mailed = (note: string) => extra.push({ kind: "email", count: 1, note, at: new Date().toISOString() })
  try { await job_(); } finally {
    await recordCost(id, [
      ...usage.map(u => ({ kind: "anthropic" as const, ...u })),
      { kind: "compute", fn: mode === "plan" ? "plan" : `draw v${n}`, ms: Date.now() - t0, at: new Date().toISOString() },
      ...extra,
    ])
  }
  async function job_() {
  const key = `subs/${id}.json`
  const load = async () => (await store().get(key, { type: "json" })) as any
  const save = async (s: any) => { s.updated = new Date().toISOString(); await store().setJSON(key, s) }
  const site = (s: any) => s.origin || process.env.URL || "https://sireneum.com"
  const pics = async (s: any, keep?: (i: number) => boolean) => {
    const out: Uint8Array[] = []
    for (let i = 0; i < (s.pictures || 0); i++) {
      if (keep && !keep(i)) continue
      const d = await store().get(`pics/${id}/${i}.jpg`, { type: "arrayBuffer" })
      if (d) out.push(new Uint8Array(d))
    }
    return out
  }
  const kick = (s: any, payload: unknown) => fetch(`${site(s)}/.netlify/functions/makeplans-draw-background`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  }).then(r => r.status < 400).catch(() => false)

  // ---------- quick setup: 3 ready-made versions from the cover library, no AI drawing ----------
  if (mode === "preset") {
    const s = await load()
    if (!s || s.planJob !== job || s.planStatus !== "queued") return
    s.planStatus = "planning"; s.planJob = null; await save(s)
    try {
      const covers = (await getCovers()).filter(c => c.active)
      if (!covers.length) throw new Error("the cover library is empty")
      const emblem = s.answers?.emblem || "leaf"
      const used = new Set<string>((s.versions || []).map((v: any) => v.cover))
      // Three versions that differ in every part: cover (least alike), seal style, sticker style and caption, color variation.
      const picks = distinctCovers(covers as any[], used, 3), caps = captions()
      const now = await load(); now.versions = now.versions || []
      const styles = [0, 1, 2].sort(() => Math.random() - 0.5)
      for (const [i, cover] of picks.entries()) {
        const n = now.versions.length + 1, c = presetColors(s.answers, i)
        const badge = sanitizeSvg(badgeSvg(s.answers?.name, emblem, c, styles[i]), BOXES.badge)
        const sticker = sanitizeSvg(stickerSvg(emblem, c, (styles[i] + 1) % 3, caps[i]), BOXES.sticker)
        await store().set(`art/${id}/v${n}/badge.svg`, badge)
        await store().set(`art/${id}/v${n}/badge.png`, new Uint8Array(await renderPng(badge, 660)).buffer as ArrayBuffer)
        await store().set(`art/${id}/v${n}/sticker.svg`, sticker)
        await store().set(`art/${id}/v${n}/sticker.png`, new Uint8Array(await renderPng(sticker, 600)).buffer as ArrayBuffer)
        const jpg = await store().get(`covers/${cover.key}.jpg`, { type: "arrayBuffer" })
        if (jpg) await store().set(`art/${id}/v${n}/scene.jpg`, jpg)
        now.versions.push({ n, status: "done", look: "ready-made", title: cover.title, concept: `Ready-made: ${cover.title}`, scale: scaleLine(), colors: c,
          cover: cover.key, focus: { x: cover.focus_x, y: cover.focus_y }, doneAt: new Date().toISOString() })
      }
      now.planStatus = "done"; now.plan = { quick: true, pictures: [], directions: [] }
      await save(now)
    } catch (e) {
      const error = String((e as Error)?.message || e).slice(0, 300)
      const now = await load(); now.planStatus = "failed"; now.planError = error; await save(now)
      mailed("quick setup failed"); await notifySireneum(`Quick setup failed: ${s.answers?.name || "(unnamed)"}`, `${error}\n\nRun ${id}`)
      return
    }
    await readyCheck()
    return
  }

  // ---------- plan ----------
  if (mode === "plan") {
    const s = await load()
    if (!s || s.planJob !== job || s.planStatus !== "queued") return
    s.planStatus = "planning"; s.planJob = null; await save(s)
    try {
      const plan = await planVersions(s.answers || {}, {
        pictures: await pics(s), needColors: s.answers?.theme?.palette === "madlibs", usage,
        catalog: await getLooks(), stats: await getLookStats(),
        covers: (await getCovers()).filter(c => c.active).map(({ key, title, description, tags }) => ({ key, title, description, tags })),
      })
      for (const d of plan.directions) await countLook(d.look, "shown")
      if (plan.newLook) await proposeLook(plan.newLook, id).catch(e => console.warn("look not saved", e))
      const now = await load()
      now.plan = plan; now.planStatus = "done"
      now.versions = now.versions || []
      const start = now.versions.length
      const jobs = plan.directions.map((_, d) => ({ n: start + d + 1, status: "queued", direction: d, look: plan.directions[d].look, job: rand(), startedAt: new Date().toISOString() }))
      now.versions.push(...jobs)
      await save(now)
      for (const v of jobs) if (!(await kick(now, { id, n: v.n, job: v.job }))) {
        const s2 = await load(); const x = s2.versions.find((y: any) => y.n === v.n)
        Object.assign(x, { status: "failed", error: "couldn't start the drawing function" }); await save(s2)
      }
    } catch (e) {
      const error = String((e as Error)?.message || e).slice(0, 300)
      const now = await load(); now.planStatus = "failed"; now.planError = error; await save(now)
      mailed("planning failed"); await notifySireneum(`Planning failed: ${s.answers?.name || "(unnamed)"}`,
        `${error}\n\nRun ${id} · ${s.answers?.owner?.email || "?"} · code ${s.code}\nAdmin: ${site(s)}/makeplans/admin/  (after fixing, use "Draw a version" on their run)`)
    }
    return
  }

  // ---------- draw one version ----------
  const s = await load()
  const v = s?.versions?.find((x: any) => x.n === n)
  if (!v || v.job !== job || v.status !== "queued") return
  const set = async (patch: Record<string, unknown>) => {
    const now = await load(); Object.assign(now.versions.find((x: any) => x.n === n), patch); await save(now); return now
  }
  await set({ status: "drawing", job: null })
  try {
    const direction = s.plan?.directions?.[v.direction ?? 0]
    if (!direction) throw new Error("no plan for this version")
    const inspiration = (i: number) => (s.plan?.pictures || []).find((p: any) => p.index === i)?.kind === "inspiration"
    const out = await drawVersion(s.answers || {}, {
      direction, colors: colorsFor(s), pictures: await pics(s, inspiration), cast: s.plan?.cast, usage,
      onStage: async (stage) => { await set({ status: stage }) },
    })
    for (const k of ["scene", "badge", "sticker"] as const) {
      await store().set(`art/${id}/v${n}/${k}.svg`, out.svg[k])
      await store().set(`art/${id}/v${n}/${k}.png`, new Uint8Array(out.png[k]).buffer as ArrayBuffer)
    }
    await set({ status: "done", title: direction.title, concept: out.concept, scale: out.scale, colors: colorsFor(s), doneAt: new Date().toISOString() })
  } catch (e) {
    const error = String((e as Error)?.message || e).slice(0, 300)
    await set({ status: "failed", error })
    mailed("drawing failed"); await notifySireneum(`Drawing failed: ${s.answers?.name || "(unnamed)"} v${n}`,
      `${error}\n\nRun ${id} · ${s.answers?.owner?.email || "?"} · code ${s.code}\nAdmin: ${site(s)}/makeplans/admin/  (after fixing, use "Draw a version" on their run)`)
  }
  await readyCheck()
  // When the last one finishes: one email with the review & launch link. (Inside job_, where load/site live.)
  async function readyCheck() {
  const now = await load()
  if (now.status === "submitted" && !now.readyNotified && now.versions.every(finished)) {
    now.readyNotified = true; await save(now)
    const done = now.versions.filter((x: any) => x.status === "done")
    mailed("ready to review"); await notifySireneum(`Ready to review: ${now.answers?.name || "(unnamed)"} (${done.length} drawn)`, [
      `${now.answers?.owner?.name || "?"} <${now.answers?.owner?.email || "?"}> sent their questionnaire with code ${now.code}.`,
      `Drawings: ${done.map((x: any) => `v${x.n} "${x.title || x.concept}"`).join(", ") || "none"}${now.versions.some((x: any) => x.status === "failed") ? " (some failed: see the admin page)" : ""}.`,
      ``, `Review and launch: ${site(now)}/api/makeplans/approve?id=${id}&t=${now.approveToken}`,
    ].join("\n"))
  }
  }
  }
}
