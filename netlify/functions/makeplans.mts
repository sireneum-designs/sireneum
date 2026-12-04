/* ── makeplans ───────────────────────────────────────────────
   Beta back end for the group planner service (sireneum.com/makeplans):
   the questionnaire (beta codes, pictures, drawings, submit, end survey), the approve → launch handoff,
   and the inbox each beta app reports to (feedback, surveys, errors, daily usage counts).

   Data lives in Netlify Blobs (store "makeplans"):
     codes/<CODE>.json            beta code: label, maxUses, uses, expires
     subs/<id>.json               one questionnaire run: answers, timings, versions, chosen, status, site
     pics/<id>/<i>.jpg            their inspiration pictures
     art/<id>/v<n>/<kind>.svg|png drawn versions (scene, badge, sticker)
     sites/<site>.json            a launched app: which run it came from, its key (hashed)
     inbox/<kind>/<site>/<t>.json reports from apps: feedback | survey | error | usage | event

   Settings (Netlify env vars on this site):
     MAKEPLANS_ADMIN_KEY   admin page + admin API (12+ characters)
     ANTHROPIC_API_KEY     drawings (makeplans-draw-background); MAKEPLANS_MODEL to override the model
     LAUNCH_SECRET         shared with the launcher (GitHub Action) to fetch a run and report back (16+ characters)
     GITHUB_DISPATCH_TOKEN GitHub token allowed to start the launcher workflow; LAUNCH_REPO (default sireneum-designs/group-planner)
     RESEND_API_KEY        emails; MAKEPLANS_FROM = the From header; MAKEPLANS_NOTIFY = where new runs and feedback go
   ─────────────────────────────────────────────────────────── */
import { getLooks, getLookStats, countLook, upsertLook, getCovers, addCover, updateCover, deleteCover, coverFile } from "../makeplans/library.mts"
import { recordCost, ledger, setupCost, appNetlify, neonProject, neonHistory, neonCost, RATES, month, setupUse, valueOf, outOfPocket, shareOf, meterMonth, type Use } from "../makeplans/cost.mts"
import { getStore } from "@netlify/blobs"
import type { Config } from "@netlify/functions"

const store = () => getStore({ name: "makeplans", consistency: "strong" })
const env = (k: string): string => (globalThis as any).Netlify?.env?.get(k) ?? process.env[k] ?? ""
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } })
const err = (message: string, status: number) => json({ error: message }, status)
const html = (body: string, status = 200) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sireneum · makeplans</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 20px;color:#1E2420;background:#F2EFE6}img{max-width:100%;border:1px solid #ccc;border-radius:10px;background:#fff}button{font:700 17px system-ui;padding:14px 22px;border-radius:12px;border:0;background:#1E2420;color:#fff;cursor:pointer}.muted{color:#666}</style>${body}`,
  { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })

const ID = /^[a-z0-9]{10,40}$/
const CODE = /^[A-Z0-9-]{3,40}$/
const MAX_VERSIONS = 3
const MAX_PIC = 3_500_000
const KINDS3 = ["scene", "badge", "sticker"]
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
const rand = (n = 20) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("")
function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}
async function sha(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("")
}
const isAdmin = (req: Request) => { const k = env("MAKEPLANS_ADMIN_KEY"); return k.length >= 12 && safeEqual(req.headers.get("x-admin-key") || "", k) }
const isLauncher = (req: Request) => { const k = env("LAUNCH_SECRET"); return k.length >= 16 && safeEqual(req.headers.get("x-launch-secret") || "", k) }

export type Version = { n: number, status: string, job?: string | null, direction?: number, look?: string, title?: string, concept?: string, scale?: string, colors?: any, error?: string, cards?: any, startedAt?: string, doneAt?: string }
export type Sub = {
  num?: number, archived?: boolean, copyOf?: number,
  id: string, token: string, code: string, created: string, updated: string,
  status: "draft" | "submitted" | "launching" | "live" | "failed",
  answers: Record<string, any>, pictures: number,
  steps: Record<string, number>, lastStep: string,
  versions: Version[], chosen: number, survey?: { felt?: string, text?: string, at: string },
  timing?: { startedAt?: string, submittedAt?: string, activeMs?: number },
  approveToken?: string, site?: { url?: string, netlify?: string, neon?: string, betaSite?: string, error?: string, paused?: boolean, version?: string, build?: string }, log: string[], updating?: string,
  origin?: string, plan?: any, planStatus?: string, planJob?: string | null, planError?: string, readyNotified?: boolean,
}
const getSub = (id: string) => store().get(`subs/${id}.json`, { type: "json" }) as Promise<Sub | null>
const putSub = (s: Sub) => { s.updated = new Date().toISOString(); return store().setJSON(`subs/${s.id}.json`, s) }
async function runFor(id: unknown, token: unknown) {
  if (typeof id !== "string" || !ID.test(id)) return null
  const s = await getSub(id)
  return s && typeof token === "string" && safeEqual(token, s.token) ? s : null
}
async function mail(to: string, subject: string, text: string, replyTo?: string) {
  const key = env("RESEND_API_KEY"), from = env("MAKEPLANS_FROM")
  if (!key || !from || !to) { console.log("mail skipped", subject); return false }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: to.split(",").map(s => s.trim()), subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
  }).catch(() => null)
  return Boolean(r?.ok)
}
const notify = (subject: string, text: string) => mail(env("MAKEPLANS_NOTIFY"), subject, text)
const origin = (req: Request) => new URL(req.url).origin

// ---------- questionnaire ----------
// Serial numbers (runs #1, #2…): a counter blob written only if nobody else wrote it in between.
async function nextNumber(key: string, atLeast = 0): Promise<number> {
  for (let i = 0; i < 8; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" }) as any
    const n = Math.max(Number(cur?.data?.n) || 0, atLeast) + 1
    const w = cur ? await store().setJSON(key, { n }, { onlyIfMatch: cur.etag }) : await store().setJSON(key, { n }, { onlyIfNew: true })
    if (w.modified) return n
  }
  throw new Error("couldn't number the run, try again")
}
// Readable beta codes: no 0/O/1/I/L to mix up.
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
const newCode = () => `MP-${Array.from(crypto.getRandomValues(new Uint8Array(5)), b => CODE_CHARS[b % CODE_CHARS.length]).join("")}`
async function start(body: any) {
  const code = String(body.code || "").trim().toUpperCase()
  if (!CODE.test(code)) return err("That code doesn't look right.", 400)
  const c = await store().get(`codes/${code}.json`, { type: "json" }) as any
  if (!c) return err("We don't know that code.", 404)
  if (c.expires && Date.parse(c.expires) < Date.now()) return err("That code has expired.", 410)
  if (c.maxUses && c.uses >= c.maxUses) return err("That code has been used up.", 410)
  const now = new Date().toISOString()
  const s: Sub = { num: await nextNumber("counters/runs.json"), id: rand(16), token: rand(32), code, created: now, updated: now, status: "draft", answers: {}, pictures: 0,
    steps: {}, lastStep: "", versions: [], chosen: 0, timing: { startedAt: now }, log: [`started with ${code}`] }
  await putSub(s)
  return json({ id: s.id, token: s.token, label: c.label || "" })
}
async function progress(s: Sub, body: any) {
  const step = String(body.step || "").slice(0, 30), ms = Number(body.ms)
  if (step && Number.isFinite(ms) && ms > 0 && ms < 6 * 3600_000) s.steps[step] = (s.steps[step] || 0) + Math.round(ms)
  if (body.next) s.lastStep = String(body.next).slice(0, 30)
  if (body.answers && s.status === "draft") s.answers = body.answers
  await putSub(s)
  return json({ ok: true })
}
async function pictures(s: Sub, body: any) {
  const list = Array.isArray(body.pictures) ? body.pictures.slice(0, 2) : []
  let n = 0
  for (const item of list) {
    const b64 = typeof item === "string" ? item.replace(/^data:image\/jpeg;base64,/, "") : ""
    if (!b64) continue
    const bytes = Buffer.from(b64, "base64")
    if (bytes.length > MAX_PIC || bytes[0] !== 0xff || bytes[1] !== 0xd8) return err("Pictures must be JPEGs under 3.5 MB.", 400)
    await store().set(`pics/${s.id}/${n}.jpg`, new Uint8Array(bytes).buffer)
    n++
  }
  for (let i = n; i < 2; i++) await store().delete(`pics/${s.id}/${i}.jpg`)
  s.pictures = n
  await putSub(s)
  return json({ ok: true, pictures: n })
}
// Start a background job (the plan, or one drawing). Returns false if it couldn't start.
async function kick(req: Request, payload: unknown) {
  const r = await fetch(`${origin(req)}/.netlify/functions/makeplans-draw-background`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  }).catch(e => { console.error(e); return null })
  return Boolean(r && r.status < 400)
}
async function startPlan(req: Request, s: Sub) {
  s.origin = origin(req); s.planStatus = "queued"; s.planJob = rand(24); s.planError = undefined; s.readyNotified = false
  await putSub(s)
  // Quick Setup: ready-made looks from the library, no AI drawing.
  if (await kick(req, { id: s.id, job: s.planJob, mode: s.answers?.setup === "quick" ? "preset" : "plan" })) return true
  s.planStatus = "failed"; s.planError = "couldn't start the planning function"; await putSub(s)
  return false
}
// One more drawing for a run that has a plan: retries the first failed direction, else the next one in turn.
async function redraw(req: Request, s: Sub) {
  const failed = s.versions.find(v => v.status === "failed" && v.direction != null && !s.versions.some(w => w.n > v.n && w.direction === v.direction && w.status !== "failed"))
  const direction = failed?.direction ?? (s.versions.length % 3)
  const v: Version = { n: s.versions.length + 1, status: "queued", direction, look: (s as any).plan?.directions?.[direction]?.look, job: rand(24), startedAt: new Date().toISOString() }
  s.versions.push(v); s.origin = origin(req); s.readyNotified = false
  await putSub(s)
  if (await kick(req, { id: s.id, n: v.n, job: v.job })) return v.n
  v.status = "failed"; v.error = "couldn't start the drawing function"; await putSub(s)
  return 0
}
// Picking up a questionnaire where it stopped (same device: the browser keeps the run's id and token).
async function resume(s: Sub) {
  return json({ status: s.status, answers: s.answers, lastStep: s.lastStep, pictures: s.pictures, copyOf: s.copyOf || null })
}
async function art(url: URL, admin: boolean) {
  const id = url.searchParams.get("id") || "", n = Number(url.searchParams.get("n")), k = url.searchParams.get("k") || ""
  const s = admin ? (ID.test(id) ? await getSub(id) : null) : await runFor(id, url.searchParams.get("t"))
  if (!s || !KINDS3.includes(k) || !(n >= 1 && n <= 30)) return err("Not found", 404)
  const ext = url.searchParams.get("f") === "svg" ? "svg" : "png"
  const data = await store().get(`art/${s.id}/v${n}/${k}.${ext}`, { type: "arrayBuffer" })
  if (!data && k === "scene") {
    // Ready-made versions use a library picture as their scene.
    const jpg = await store().get(`art/${s.id}/v${n}/scene.jpg`, { type: "arrayBuffer" })
    if (jpg) return new Response(jpg, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" } })
  }
  if (!data) return err("Not found", 404)
  return new Response(data, { headers: { "content-type": ext === "svg" ? "image/svg+xml" : "image/png", "cache-control": "private, max-age=3600" } })
}
async function submit(req: Request, s: Sub, body: any) {
  if (s.status !== "draft") return json({ ok: true, already: true })
  if (body.answers) s.answers = body.answers
  s.status = "submitted"
  s.timing = { ...s.timing, submittedAt: new Date().toISOString(), activeMs: Number(body.activeMs) || undefined }
  s.approveToken = rand(32)
  s.log.push("submitted; planning drawings")
  await putSub(s)
  const c = s.copyOf ? null : await store().get(`codes/${s.code}.json`, { type: "json" }) as any
  if (c) { c.uses = (c.uses || 0) + 1; await store().setJSON(`codes/${s.code}.json`, c) }
  // The drawings happen now, in the background; Sireneum gets one email when they're ready to review.
  if (!(await startPlan(req, s))) await notify(`Couldn't start drawings: ${s.answers.name || "(unnamed)"}`, `Run ${s.id}. Use "Draw a version" on the admin page: ${origin(req)}/makeplans/admin/`)
  return json({ ok: true })
}
// Admin: a fresh run from an earlier one's answers and pictures. It opens in the questionnaire on the review screen,
// so everything can be checked or changed; Send starts the drawings as usual. Costs nothing until then.
async function copyRun(req: Request, from: Sub, name?: string) {
  const now = new Date().toISOString()
  const answers = structuredClone(from.answers || {})
  if (name) answers.name = String(name).slice(0, 60)
  const s: Sub = { num: await nextNumber("counters/runs.json"), id: rand(16), token: rand(32), code: from.code, created: now, updated: now, status: "draft", answers, pictures: from.pictures || 0,
    steps: {}, lastStep: "review", versions: [], chosen: 0, timing: { startedAt: now }, copyOf: from.num,
    log: [`copied from run #${from.num ?? "?"} ${from.id} (${from.answers?.name || "unnamed"}); waiting for review in the questionnaire`] } as Sub
  for (let i = 0; i < s.pictures; i++) {
    const d = await store().get(`pics/${from.id}/${i}.jpg`, { type: "arrayBuffer" })
    if (d) await store().set(`pics/${s.id}/${i}.jpg`, d)
  }
  await putSub(s)
  return json({ id: s.id, url: `/makeplans/?run=${s.id}&t=${s.token}&code=${encodeURIComponent(s.code)}` })
}
async function survey(s: Sub, body: any) {
  s.survey = { felt: String(body.felt || "").slice(0, 30), text: String(body.text || "").slice(0, 4000), at: new Date().toISOString() }
  await putSub(s)
  return json({ ok: true })
}

// ---------- approve → launch ----------
async function approvePage(url: URL) {
  const id = url.searchParams.get("id") || ""
  const s = ID.test(id) ? await getSub(id) : null
  if (!s || !s.approveToken || !safeEqual(url.searchParams.get("t") || "", s.approveToken)) return html("<p>That link doesn't work.</p>", 404)
  const a = s.answers
  if (s.status !== "submitted" && s.status !== "failed") return html(`<h1>${esc(a.name)}</h1><p>Status: <b>${esc(s.status)}</b>${s.site?.url ? ` · <a href="${esc(s.site.url)}">${esc(s.site.url)}</a>` : ""}</p>`)
  const done = s.versions.filter(x => x.status === "done")
  const img = (n: number, k: string, style = "") => `<img style="${style}" src="/api/makeplans/art?id=${s.id}&t=${s.token}&n=${n}&k=${k}" alt="${k}">`
  return html(`<h1>Launch ${esc(a.name)}?</h1>
    <p>${esc(a.owner?.name)} · ${esc(a.owner?.email)} · ${esc(a.size)} people · ${esc((a.types || []).join(", "))}</p>
    <p class="muted">Code ${esc(s.code)} · ${done.length} drawn version${done.length === 1 ? "" : "s"}; the organizer picks one the first time they open the app${s.status === "failed" ? ` · last launch failed: ${esc(s.site?.error)}` : ""}${s.planStatus && s.planStatus !== "done" ? ` · drawings: ${esc(s.planStatus)}` : ""}</p>
    ${done.map(x => `<h3 style="margin:22px 0 6px">${x.n}. ${esc(x.title || "")}</h3><p class="muted" style="margin:0 0 8px">${esc(x.concept || "")} · Scale: ${esc(x.scale || "")}</p>
      ${img(x.n, "scene")}<p>${img(x.n, "badge", "width:45%")} ${img(x.n, "sticker", "width:45%")}</p>`).join("")}
    <form method="post" action="/api/makeplans/approve"><input type="hidden" name="id" value="${s.id}"><input type="hidden" name="t" value="${esc(s.approveToken)}">
    <button${done.length ? "" : " disabled"}>Approve &amp; launch</button></form>
    <p class="muted">Launching creates their Netlify site, sets it up and emails the owner the link. Takes a few minutes.</p>`)
}
async function dispatch(id: string, api: string): Promise<{ ok: boolean, error?: string }> {
  const token = env("GITHUB_DISPATCH_TOKEN"), repo = env("LAUNCH_REPO") || "sireneum-designs/group-planner"
  if (!token) return { ok: false, error: "GITHUB_DISPATCH_TOKEN isn't set" }
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "sireneum-makeplans" },
      body: JSON.stringify({ event_type: "launch", client_payload: { id, api } }),
    })
    return r.ok ? { ok: true } : { ok: false, error: `GitHub ${r.status}: ${(await r.text()).slice(0, 200)}` }
  } catch (e) {
    return { ok: false, error: String(e) }
  }
}
async function approve(req: Request) {
  const f = await req.formData()
  const id = String(f.get("id") || "")
  const s = ID.test(id) ? await getSub(id) : null
  if (!s || !s.approveToken || !safeEqual(String(f.get("t") || ""), s.approveToken)) return html("<p>That link doesn't work.</p>", 404)
  if (s.status !== "submitted" && s.status !== "failed") return html(`<p>Already ${esc(s.status)}.</p>`)
  const r = await dispatch(s.id, `${origin(req)}/api/makeplans`)
  if (!r.ok) return html(`<p>Couldn't start the launcher: ${esc(r.error)}</p><p class="muted">Check GITHUB_DISPATCH_TOKEN and LAUNCH_REPO.</p>`, 502)
  s.status = "launching"; s.log.push("approved, launching"); await putSub(s)
  return html(`<h1>Launching ${esc(s.answers.name)}</h1><p>The launcher is building their site. You'll get an email when it's live (usually 3–6 minutes).</p>`)
}
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "group"
// A library cover for groups with no group or place photo (the planner's pick), sent to the launcher as their photo.
async function coverFor(s: any) {
  const pics = s.plan?.pictures || []
  if (pics.some((p: any) => p.kind === "group_photo" || p.kind === "place_photo") || !s.plan?.cover) return null
  const c = (await getCovers()).find(x => x.key === s.plan.cover && x.active)
  const data = c ? await coverFile(c.key) : null
  if (!c || !data) return null
  await updateCover(c.key, { usedBump: 1 } as any).catch(() => {})
  return { key: c.key, b64: Buffer.from(data).toString("base64"), focus_x: c.focus_x, focus_y: c.focus_y, tint: true }
}
async function launchData(req: Request, id: string) {
  const s = await getSub(id)
  if (!s) return err("Not found", 404)
  // Archived or no longer launching: the launcher stops here, before creating anything.
  if (s.archived || s.status !== "launching") return err(`This run isn't launching (${s.archived ? "archived" : s.status}).`, 410)
  const b64 = async (key: string) => { const d = await store().get(key, { type: "arrayBuffer" }); return d ? Buffer.from(d).toString("base64") : null }
  const versions = []
  for (const v of s.versions.filter(x => x.status === "done")) {
    const files: Record<string, string | null> = {}
    for (const k of KINDS3) { files[`${k}.svg`] = await b64(`art/${s.id}/v${v.n}/${k}.svg`); files[`${k}.png`] = await b64(`art/${s.id}/v${v.n}/${k}.png`) }
    files["photo.jpg"] = (v as any).cover ? await b64(`art/${s.id}/v${v.n}/scene.jpg`) : null
    versions.push({ n: v.n, title: v.title, scale: v.scale, colors: v.colors, focus: (v as any).focus || null, files })
  }
  const pics = []
  for (let i = 0; i < s.pictures; i++) pics.push(await b64(`pics/${s.id}/${i}.jpg`))
  // The app's beta identity: one per run. A fresh key is issued on every launch and only returned here.
  const site = s.site?.betaSite || `${slugify(s.answers.name || "group")}-${s.id.slice(0, 6)}`
  const key = rand(40)
  const rec = await store().get(`sites/${site}.json`, { type: "json" }) as any
  await store().setJSON(`sites/${site}.json`, { ...(rec || { created: new Date().toISOString() }), site, subId: s.id, name: s.answers.name, keyHash: await sha(key) })
  if (!s.site?.betaSite) { s.site = { ...s.site, betaSite: site }; await putSub(s) }
  return json({ id: s.id, answers: s.answers, chosen: s.chosen, versions, pictures: pics,
    plan: { pictures: s.plan?.pictures || [], colors: s.plan?.colors || null },
    cover: await coverFor(s),
    site: { netlify: s.site?.netlify || null, neon: s.site?.neon || null }, // reused by a relaunch
    beta: { collector: `${origin(req)}/api/makeplans/beta`, site, key } })
}
async function launched(req: Request, id: string, body: any) {
  const s = await getSub(id)
  if (!s) return err("Not found", 404)
  const at = new Date().toISOString()
  // A duplicate launcher that started after this run went live must not mark it failed.
  if (!body.ok && s.status === "live") { s.log.push(`ignored a late launcher failure: ${String(body.error || "").slice(0, 120)}`); await putSub(s); return json({ ok: true, ignored: true }) }
  if (s.archived) {
    // Archived while the launcher was running: keep what it made on record, change nothing else.
    s.site = { ...s.site, ...(body.url ? { url: String(body.url) } : {}), ...(body.netlify ? { netlify: String(body.netlify) } : {}), ...(body.neon ? { neon: String(body.neon) } : {}) }
    s.log.push(`launcher reported ${body.ok ? "a live site" : "a failure"} after archiving`); await putSub(s)
    await notify(`Archived run finished launching: ${s.answers?.name}`, `${body.url || body.error || ""}\nPause or remove it from the admin page.`)
    return json({ ok: true, archived: true })
  }
  if (body.neon) s.site = { ...s.site, neon: String(body.neon) }
  if (body.netlify) s.site = { ...s.site, netlify: String(body.netlify) }
  await recordCost(id, [
    ...(Number(body.deploys) > 0 ? [{ kind: "deploy" as const, count: Number(body.deploys), note: body.ok ? "launch" : "failed launch", at }] : []),
    { kind: "email", count: body.ok ? 2 : 1, note: body.ok ? "app ready + notice" : "launch failed notice", at },
  ])
  if (body.ok) {
    s.status = "live"; s.site = { ...s.site, url: String(body.url || ""), ...(body.version ? { version: String(body.version).slice(0, 20), build: String(body.build || "").slice(0, 12) } : {}) }
    s.log.push(`live at ${s.site.url}${body.version ? ` (v${body.version})` : ""}`)
    // An update (admin → Update app): no "your app is ready" email to the organizer, just a note to Sireneum.
    if (s.updating) {
      delete s.updating; await putSub(s)
      await notify(`${s.answers.name} updated to v${s.site.version || "?"}`, s.site.url || "")
      return json({ ok: true })
    }
    await putSub(s)
    const a = s.answers
    await mail(a.owner?.email || "", `${a.name} is ready`, [
      `Hi ${String(a.owner?.name || "").split(" ")[0] || "there"},`, ``,
      `Your group's planner is ready: ${s.site.url}`, ``,
      `Open it on your phone and sign in with this email address. You'll get a 6-digit code, no password. Then use "Add to Home Screen" so it opens like an app.`,
      `Invite people from the People tab, or share the link: anyone who asks to join waits for you to let them in.`, ``,
      `It's a free beta. Tap "Send feedback" in the app anytime, good or bad.`, ``,
      `Sireneum`,
    ].join("\n"))
    await notify(`${a.name} is live`, `${s.site.url}\nOwner: ${a.owner?.email}`)
  } else if (s.updating) {
    // A failed update leaves the old version running.
    delete s.updating; s.status = "live"; s.log.push(`update failed: ${String(body.error || "unknown").slice(0, 300)}`); await putSub(s)
    await notify(`Update failed: ${s.answers.name}`, `${String(body.error || "unknown").slice(0, 500)}\nThe app keeps running its old version.`)
  } else {
    s.status = "failed"; s.site = { ...s.site, error: String(body.error || "unknown").slice(0, 500) }
    s.log.push(`launch failed: ${s.site.error}`); await putSub(s)
    await notify(`Launch failed: ${s.answers.name}`, `${s.site.error}\nRetry from ${origin(req)}/makeplans/admin/`)
  }
  return json({ ok: true })
}

// ---------- app versions: the template's CHANGELOG.md (private repo, read with the launcher's token; cached an hour) ----------
async function appVersions(): Promise<{ latest: string | null, changelog: string }> {
  const c = await store().get("meta/changelog.json", { type: "json" }) as any
  if (c && Date.now() - c.at < 3600_000) return { latest: c.latest, changelog: c.changelog }
  const token = env("GITHUB_DISPATCH_TOKEN"), repo = env("LAUNCH_REPO") || "sireneum-designs/group-planner"
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/CHANGELOG.md`, {
    headers: { accept: "application/vnd.github.raw+json", "user-agent": "sireneum-makeplans", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }).catch(() => null)
  if (!r?.ok) return { latest: c?.latest || null, changelog: c?.changelog || "" }
  const changelog = (await r.text()).slice(0, 60_000)
  const latest = changelog.match(/^##\s+(\d+\.\d+\.\d+)/m)?.[1] || null
  await store().setJSON("meta/changelog.json", { at: Date.now(), latest, changelog })
  return { latest, changelog }
}

// ---------- reports from beta apps ----------
const KINDS = new Set(["feedback", "survey", "error", "usage", "event"])
// Each app asks about once a minute whether Sireneum has paused it (admin → Pause app).
async function appStatus(req: Request) {
  const site = req.headers.get("x-beta-site") || "", key = req.headers.get("x-beta-key") || ""
  if (!/^[a-z0-9-]{3,60}$/.test(site)) return err("unknown app", 401)
  const rec = await store().get(`sites/${site}.json`, { type: "json" }) as any
  if (!rec || !safeEqual(await sha(key), rec.keyHash)) return err("unknown app", 401)
  const p = await store().get(`paused/${site}.json`, { type: "json" }) as any
  return json({ paused: Boolean(p?.paused) }, 200)
}
// Sireneum help: the admin page asks for a one-time ticket (5 minutes); the app checks it here before letting us in read-only.
async function supportTicket(id: string) {
  const s = await getSub(id)
  if (!s?.site?.betaSite || !s.site.url || s.status !== "live") return err("This run has no live app.", 400)
  const ticket = rand(40)
  await store().setJSON(`support/${s.site.betaSite}/${await sha(ticket)}.json`, { exp: Date.now() + 5 * 60_000 })
  s.log.push("opened Sireneum view"); await putSub(s)
  return json({ url: `${s.site.url.replace(/\/$/, "")}/api/support/enter?t=${encodeURIComponent(ticket)}` })
}
async function supportCheck(req: Request) {
  const site = req.headers.get("x-beta-site") || "", key = req.headers.get("x-beta-key") || ""
  if (!/^[a-z0-9-]{3,60}$/.test(site)) return err("unknown app", 401)
  const rec = await store().get(`sites/${site}.json`, { type: "json" }) as any
  if (!rec || !safeEqual(await sha(key), rec.keyHash)) return err("unknown app", 401)
  const ticket = String((await req.json().catch(() => ({})))?.ticket || "")
  if (!ticket) return err("no ticket", 400)
  const k = `support/${site}/${await sha(ticket)}.json`
  const t = await store().get(k, { type: "json" }) as any
  if (!t) return err("bad ticket", 401)
  await store().delete(k)
  return t.exp > Date.now() ? json({ ok: true }) : err("expired", 401)
}
async function report(req: Request, kind: string) {
  if (!KINDS.has(kind)) return err("Not found", 404)
  const site = req.headers.get("x-beta-site") || "", key = req.headers.get("x-beta-key") || ""
  if (!/^[a-z0-9-]{3,60}$/.test(site)) return err("unknown app", 401)
  const rec = await store().get(`sites/${site}.json`, { type: "json" }) as any
  if (!rec || !safeEqual(await sha(key), rec.keyHash)) return err("unknown app", 401)
  const text = await req.text()
  if (text.length > 20_000) return err("too big", 413)
  let data: any
  try { data = JSON.parse(text) } catch { return err("bad json", 400) }
  const at = new Date().toISOString()
  const name = kind === "usage" ? `inbox/usage/${site}/${String(data.day || at).slice(0, 10)}.json` : `inbox/${kind}/${site}/${at}-${rand(4)}.json`
  await store().setJSON(name, { site, app: rec.name, at, ...data })
  // Which look an organizer picked: feeds the look stats, so better-liked looks get dealt more.
  if (kind === "event" && data.name === "art-choice" && rec.subId) {
    const sub = await getSub(rec.subId)
    const picked = sub?.versions.filter(v => v.status === "done")[Number(data.value)]
    await countLook(picked?.look, "picked").catch(() => {})
  }
  // Apps report their version with the weekly counts: keep the run's record current.
  if (kind === "usage" && data.version && rec.subId) {
    const sub = await getSub(rec.subId)
    if (sub && sub.site?.version !== data.version) { sub.site = { ...sub.site, version: String(data.version).slice(0, 20) }; await putSub(sub) }
  }
  if (kind === "feedback") await notify(`Feedback from ${rec.name}`, `${data.text}\n\n(${data.role || "member"} · page ${data.page || "?"})`)
  if (kind === "survey") await notify(`After-event survey: ${rec.name}`, `Helped: ${data.helped}\nMissing: ${data.missing}\nWould pay $99: ${data.pay}`)
  return json({ ok: true })
}

// ---------- admin ----------
async function listJSON(prefix: string, limit = 200) {
  const { blobs } = await store().list({ prefix })
  const keys = blobs.map(b => b.key).sort().reverse().slice(0, limit)
  return Promise.all(keys.map(async k => ({ key: k, ...(await store().get(k, { type: "json" }) as any) })))
}
async function overview(req: Request) {
  // Runs from before numbering get numbers in the order they were started (once).
  const all = (await listJSON("subs/", 500)) as any[]
  const unnumbered = all.filter(x => !x.num).sort((a, b) => String(a.created).localeCompare(String(b.created)))
  if (unnumbered.length) {
    const top = Math.max(0, ...all.map(x => Number(x.num) || 0))
    for (const [i, x] of unnumbered.entries()) { const { key, ...sub } = x; sub.num = top + i + 1; await putSub(sub as Sub) }
    await store().setJSON("counters/runs.json", { n: top + unnumbered.length })
  }
  const codes = await listJSON("codes/")
  const subs = (await listJSON("subs/", 500)).map((s: any) => ({
    num: s.num, archived: Boolean(s.archived), copyOf: s.copyOf || null, id: s.id, token: s.token, code: s.code, status: s.status, created: s.created, updated: s.updated, name: s.answers?.name, owner: s.answers?.owner?.email,
    lastStep: s.lastStep, steps: s.steps, pictures: s.pictures, versions: s.versions?.map((v: any) => ({ n: v.n, status: v.status, title: v.title, concept: v.concept, scale: v.scale, error: v.error })),
    chosen: s.chosen, survey: s.survey, timing: s.timing, site: s.site, log: s.log, planStatus: s.planStatus, planError: s.planError,
    approve: ["submitted", "failed"].includes(s.status) ? `/api/makeplans/approve?id=${s.id}&t=${s.approveToken}` : null,
  }))
  const inbox: Record<string, unknown[]> = {}
  for (const k of ["feedback", "survey", "error", "event"]) inbox[k] = await listJSON(`inbox/${k}/`, 100)
  const usage = await listJSON("inbox/usage/", 300)
  // Costs per run: setup from the ledger; ongoing from the app's own meter (latest weekly report) and Neon.
  const latestUsage = new Map<string, any>()
  for (const u of usage as any[]) if (!latestUsage.has(u.site) || String(u.day) > String(latestUsage.get(u.site).day)) latestUsage.set(u.site, u)
  const raw = new Map((await listJSON("subs/", 500)).map((s: any) => [s.id, s]))
  const thisMonth = month()
  const uses: { x: any, all: Use, now: Use }[] = []
  await Promise.all(subs.map(async (x: any) => {
    const s: any = raw.get(x.id)
    const entries = await ledger(x.id)
    const setup = setupCost(entries)
    const meter = latestUsage.get(s?.site?.betaSite)?.meter
    let neon = null
    if (s?.site?.neon) { await neonProject(s.site.neon); neon = neonCost(await neonHistory(s.site.neon)) }
    const app = appNetlify(meter), appNow = appNetlify(await meterMonth(s?.site?.betaSite, meter) || undefined)
    const neonNowValue = neon?.thisMonth?.period === thisMonth ? neon.thisMonth.cuHours * RATES.neon.launchEquivalent.cuHour + neon.thisMonth.storageGb * RATES.neon.launchEquivalent.gbMonth : 0
    const all = { ...setupUse(entries), credits: setup.netlify.credits + (app?.credits || 0), neonValueUsd: neon?.launchEquivalentUsd || 0 }
    const now = { ...setupUse(entries, thisMonth), neonValueUsd: neonNowValue }
    now.credits += appNow?.credits || 0
    uses.push({ x, all, now })
    x.cost = { setup, app, neon, usd: setup.usd + (app?.usd || 0) + (neon?.usd || 0), value: valueOf(all), valueMonth: valueOf(now), use: all, useMonth: now }
  }))
  // The month across every run: how much of each allowance is used, and what goes past it.
  const total: Use = uses.reduce((t, u) => ({ anthropicUsd: t.anthropicUsd + u.now.anthropicUsd, credits: t.credits + u.now.credits, neonValueUsd: t.neonValueUsd + u.now.neonValueUsd }), { anthropicUsd: 0, credits: 0, neonValueUsd: 0 })
  const oop = outOfPocket(total)
  for (const u of uses) u.x.cost.outOfPocketMonth = shareOf(u.now, total, oop)
  const portfolio = { month: thisMonth, total, value: valueOf(total), outOfPocket: oop,
    neonMaxPct: Math.max(0, ...uses.map(u => u.x.cost.neon?.thisMonth?.pctCompute || 0)) }
  return json({ codes, subs, inbox, usage, rates: RATES, portfolio, versions: await appVersions(), neonKey: Boolean(process.env.NEON_API_KEY),
    looks: await getLooks(), lookStats: await getLookStats(), covers: await getCovers(origin(req)) })
}
async function saveCode(body: any) {
  let code = String(body.code || "").trim().toUpperCase()
  if (!code) { do code = newCode(); while (await store().get(`codes/${code}.json`)) }
  if (!CODE.test(code)) return err("Codes: 3–40 letters, numbers or dashes.", 400)
  const prev = await store().get(`codes/${code}.json`, { type: "json" }) as any
  const days = Number(body.expiresDays)
  await store().setJSON(`codes/${code}.json`, {
    code, label: String(body.label || "").slice(0, 80), maxUses: Math.max(0, Number(body.maxUses) || 0), uses: prev?.uses || 0, sent: prev?.sent || [],
    expires: days > 0 ? new Date(Date.now() + days * 864e5).toISOString() : null, created: prev?.created || new Date().toISOString(),
  })
  return json({ ok: true, code })
}

// Send a code: emailed from here, or (texts) just logged, since the text goes out from Rachel's own phone.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
async function sendCode(code: string, body: any) {
  const key = `codes/${code}.json`
  const c = await store().get(key, { type: "json" }) as any
  if (!c) return err("No such code.", 404)
  const to = String(body.to || "").trim().slice(0, 120), via = body.via === "text" ? "text" : "email"
  const message = String(body.message || "").slice(0, 4000)
  if (via === "email") {
    if (!EMAIL.test(to)) return err("That email doesn't look right.", 400)
    if (!message.trim()) return err("Write a message first.", 400)
    if (!await mail(to, String(body.subject || "Your Make Plans beta code").slice(0, 140), message, env("MAKEPLANS_NOTIFY") || undefined)) return err("The email didn't send. Try again in a minute.", 502)
  }
  c.sent = [...(c.sent || []), { to, via, at: new Date().toISOString() }].slice(-20)
  if (!c.label && body.name) c.label = String(body.name).slice(0, 80)
  await store().setJSON(key, c)
  return json({ ok: true })
}

export default async (req: Request) => {
  const url = new URL(req.url)
  const route = url.pathname.replace(/^\/api\/makeplans\/?/, "")
  const m = req.method
  try {
    if (m === "POST" && route === "start") return await start(await req.json())
    if (m === "GET" && route === "art") return await art(url, isAdmin(req))
    if (m === "GET" && route === "cover") {
      const data = await coverFile(url.searchParams.get("k") || "")
      return data ? new Response(data, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600" } }) : err("Not found", 404)
    }
    if (m === "GET" && route === "picture") {
      const s = await runFor(url.searchParams.get("id"), url.searchParams.get("t")), i = Number(url.searchParams.get("i"))
      const data = s && (i === 0 || i === 1) ? await store().get(`pics/${s.id}/${i}.jpg`, { type: "arrayBuffer" }) : null
      return data ? new Response(data, { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store" } }) : err("Not found", 404)
    }
    if (m === "GET" && route === "resume") {
      const s = await runFor(url.searchParams.get("id"), url.searchParams.get("t"))
      return s ? await resume(s) : err("Not found", 404)
    }
    if (m === "POST" && ["progress", "pictures", "submit", "survey"].includes(route)) {
      const body = await req.json()
      const s = await runFor(body.id, body.token)
      if (!s) return err("This setup has expired. Start again with your code.", 404)
      if (route === "progress") return await progress(s, body)
      if (route === "pictures") return await pictures(s, body)
      if (route === "submit") return await submit(req, s, body)
      return await survey(s, body)
    }
    if (m === "GET" && route === "approve") return await approvePage(url)
    if (m === "POST" && route === "approve") return await approve(req)
    const launch = route.match(/^(launch|launched)\/([a-z0-9]+)$/)
    if (launch) {
      if (!isLauncher(req)) return err("Not found", 404)
      if (m === "GET" && launch[1] === "launch") return await launchData(req, launch[2])
      if (m === "POST" && launch[1] === "launched") return await launched(req, launch[2], await req.json())
    }
    const rep = route.match(/^beta\/(\w+)$/)
    if (m === "GET" && route === "beta/status") return await appStatus(req)
    if (m === "POST" && route === "beta/support-check") return await supportCheck(req)
    if (rep && m === "POST") return await report(req, rep[1])
    if (route.startsWith("admin/")) {
      if (!isAdmin(req)) return err("Wrong admin key.", 401)
      if (m === "GET" && route === "admin/overview") return await overview(req)
      if (m === "POST" && route === "admin/looks") return json({ look: await upsertLook(await req.json()) })
      if (m === "POST" && route === "admin/covers") {
        const b = await req.json()
        const b64 = String(b.image || "").replace(/^data:image\/jpeg;base64,/, "")
        if (b64.length > 6_000_000) return err("Picture too big (keep it under ~4 MB).", 413)
        return json({ cover: await addCover(b, new Uint8Array(Buffer.from(b64, "base64"))) })
      }
      const cv = route.match(/^admin\/covers\/([a-z0-9-]+)$/)
      if (cv && m === "PATCH") return json({ cover: await updateCover(cv[1], await req.json()) })
      if (cv && m === "DELETE") { await deleteCover(cv[1]); return json({ ok: true }) }
      if (m === "POST" && route === "admin/codes") return await saveCode(await req.json())
      const snd = route.match(/^admin\/codes\/([A-Z0-9-]+)\/send$/)
      if (m === "POST" && snd) return await sendCode(snd[1], await req.json())
      const del = route.match(/^admin\/codes\/([A-Z0-9-]+)$/)
      if (m === "DELETE" && del) { await store().delete(`codes/${del[1]}.json`); return json({ ok: true }) }
      // Everything about one run in one file (answers, timings, pictures, every drawing and what fed it), for review.
      const ex = route.match(/^admin\/run\/([a-z0-9]+)$/)
      if (m === "GET" && ex) {
        const s = await getSub(ex[1]); if (!s) return err("Not found", 404)
        const b64 = async (key: string) => { const d = await store().get(key, { type: "arrayBuffer" }); return d ? Buffer.from(d).toString("base64") : null }
        const pictures = []
        for (let i = 0; i < s.pictures; i++) pictures.push(await b64(`pics/${s.id}/${i}.jpg`))
        const versions = []
        for (const v of s.versions) {
          const files: Record<string, string | null> = {}
          if (v.status === "done") for (const k of KINDS3) { files[`${k}.svg`] = await b64(`art/${s.id}/v${v.n}/${k}.svg`); files[`${k}.png`] = await b64(`art/${s.id}/v${v.n}/${k}.png`) }
          versions.push({ ...v, job: undefined, files })
        }
        const { token, approveToken, ...rest } = s
        return json({ ...rest, versions, pictures })
      }
      // Draw (another) version for a run that's already been sent, e.g. after a drawing failure was fixed.
      const ad = route.match(/^admin\/draw\/([a-z0-9]+)$/)
      if (m === "POST" && ad) {
        const s = await getSub(ad[1]); if (!s) return err("Not found", 404)
        if (s.planStatus === "queued" || s.planStatus === "planning") return err("Still planning.", 409)
        // No plan yet (or it failed): plan again, which draws 3. Otherwise draw one more from the plan.
        if (s.planStatus !== "done" || s.answers?.setup === "quick") return (await startPlan(req, s)) ? json({ ok: true, planning: true }) : err("Couldn't start planning.", 502)
        const n = await redraw(req, s)
        return n ? json({ n }) : err("Couldn't start drawing.", 502)
      }
      const sv = route.match(/^admin\/support\/([a-z0-9]+)$/)
      if (m === "POST" && sv) return await supportTicket(sv[1])
      const ar = route.match(/^admin\/(archive|pause)\/([a-z0-9]+)$/)
      if (m === "POST" && ar) {
        const s = await getSub(ar[2]); if (!s) return err("Not found", 404)
        const on = Boolean((await req.json().catch(() => ({}))).on)
        if (ar[1] === "archive") {
          s.archived = on
          if (on && s.status === "launching") s.status = "failed"
          s.log.push(on ? "archived" : "unarchived")
        } else {
          if (!s.site?.betaSite) return err("This run has no app to pause.", 400)
          s.site = { ...s.site, paused: on }
          await store().setJSON(`paused/${s.site.betaSite}.json`, { paused: on, at: new Date().toISOString() })
          s.log.push(on ? "app paused" : "app resumed")
        }
        await putSub(s)
        return json({ ok: true })
      }
      // Change the organizer's email. On a live app this relaunches it (reusing its site and database) so the app's
      // organizer setting changes too: one deploy. The new address gets the "is ready" email.
      const ow = route.match(/^admin\/owner\/([a-z0-9]+)$/)
      if (m === "POST" && ow) {
        const s = await getSub(ow[1]); if (!s) return err("Not found", 404)
        const email = String((await req.json().catch(() => ({}))).email || "").trim().toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("That email doesn't look right.", 400)
        const before = s.answers?.owner?.email || ""
        s.answers = { ...s.answers, owner: { ...(s.answers?.owner || {}), email } }
        s.log.push(`organizer email ${before || "(none)"} → ${email}`)
        if (s.status === "live") {
          const r = await dispatch(s.id, `${origin(req)}/api/makeplans`)
          if (!r.ok) { await putSub(s); return err(`Saved, but couldn't relaunch: ${r.error}`, 502) }
          s.status = "launching"; s.log.push("relaunching to apply the new organizer email")
        }
        await putSub(s)
        return json({ ok: true, relaunching: s.status === "launching" })
      }
      const cp = route.match(/^admin\/copy\/([a-z0-9]+)$/)
      if (m === "POST" && cp) {
        const from = await getSub(cp[1]); if (!from) return err("Not found", 404)
        return await copyRun(req, from, (await req.json().catch(() => ({}))).name)
      }
      // Update a live app to the latest version: relaunch on its own site and database (one deploy, 15 credits).
      const up = route.match(/^admin\/update\/([a-z0-9]+)$/)
      if (m === "POST" && up) {
        const s = await getSub(up[1]); if (!s) return err("Not found", 404)
        if (s.status !== "live") return err("Only a live app can be updated.", 409)
        const r = await dispatch(s.id, `${origin(req)}/api/makeplans`); if (!r.ok) return err(r.error || "failed", 502)
        const latest = (await appVersions()).latest
        s.status = "launching"; s.updating = latest || "latest"; s.log.push(`updating v${s.site?.version || "1.0.0"} → v${latest || "latest"}`)
        await putSub(s); return json({ ok: true })
      }
      const re = route.match(/^admin\/relaunch\/([a-z0-9]+)$/)
      if (m === "POST" && re) {
        const s = await getSub(re[1]); if (!s) return err("Not found", 404)
        if (s.status === "live") return err("This app is already live.", 409)
        const r = await dispatch(s.id, `${origin(req)}/api/makeplans`); if (!r.ok) return err(r.error || "failed", 502)
        s.status = "launching"; s.log.push("relaunched"); await putSub(s); return json({ ok: true })
      }
    }
    return err("Not found", 404)
  } catch (e) {
    console.error(e)
    // The admin page shows the real reason (e.g. "A look needs a name"); everyone else gets a plain message.
    if (route.startsWith("admin/") && isAdmin(req)) return err(String((e as Error)?.message || e).slice(0, 300), 400)
    return err("Something went wrong on the server.", 500)
  }
}

export const config: Config = {
  path: "/api/makeplans/*",
  rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
