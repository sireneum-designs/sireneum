// Growing libraries for Make Plans, kept in the makeplans store and edited on the admin page:
//   looks/catalog.json   visual looks the drawings are made in (seeded from draw.mts; the planner can propose new ones)
//   looks/stats.json     how often each look was dealt and picked, so better-liked looks come up more
//   covers/index.json    default cover pictures for groups that upload no photo; files at covers/<key>.jpg
import { getStore } from "@netlify/blobs"
import { seedLooks, type LookEntry, type CoverEntry } from "./draw.mts"
import SEED_COVERS from "./seed-covers.json" with { type: "json" }

const store = () => getStore({ name: "makeplans", consistency: "strong" })
const slug = (s: string) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)
export type LookStats = Record<string, { shown: number, picked: number }>
export type Cover = CoverEntry & { focus_x: number, focus_y: number, active: boolean, added: string, used?: number, rights?: string }

export async function getLooks(): Promise<LookEntry[]> {
  const list = (await store().get("looks/catalog.json", { type: "json" }) as LookEntry[] | null) || []
  // New seed looks (added in draw.mts) join the catalogue once; looks are retired, never deleted, so nothing comes back.
  const missing = seedLooks().filter(l => !list.some(x => x.key === l.key))
  if (!missing.length) return list
  const next = [...list, ...missing]
  await store().setJSON("looks/catalog.json", next)
  return next
}
const saveLooks = (list: LookEntry[]) => store().setJSON("looks/catalog.json", list)

/** Add or edit a look (admin). Keeps the key stable once made. */
export async function upsertLook(e: Partial<LookEntry>) {
  const list = await getLooks()
  const key = slug(e.key || e.name || "")
  if (!key || !e.name || !e.style) throw new Error("A look needs a name and a style description.")
  const prev = list.find(l => l.key === key)
  const next: LookEntry = {
    key, name: String(e.name).slice(0, 60), style: String(e.style).slice(0, 900), badge: String(e.badge || prev?.badge || "").slice(0, 700),
    sticker: String(e.sticker || prev?.sticker || "").slice(0, 500), sketch: Boolean(e.sketch ?? prev?.sketch),
    status: (["active", "proposed", "retired"] as const).includes(e.status as any) ? e.status! : prev?.status || "active",
    source: prev?.source || e.source || "rachel", added: prev?.added || new Date().toISOString().slice(0, 10), note: String(e.note ?? prev?.note ?? "").slice(0, 300),
  }
  if (!next.badge) throw new Error("Describe the badge (it's also the app icon).")
  if (!next.sticker) throw new Error("Describe the sticker.")
  await saveLooks(prev ? list.map(l => (l.key === key ? next : l)) : [...list, next])
  return next
}

/** The planner's idea for a new look: saved as "proposed" for review, never used until approved. */
export async function proposeLook(idea: Record<string, string>, runId: string) {
  const list = await getLooks()
  let key = slug(idea.key || idea.name), n = 2
  if (!key) return
  if (list.some(l => l.name.toLowerCase() === String(idea.name).toLowerCase())) return
  while (list.some(l => l.key === key)) key = `${slug(idea.key || idea.name)}-${n++}`
  list.push({ key, name: idea.name.slice(0, 60), style: idea.style.slice(0, 900), badge: (idea.badge || "").slice(0, 700), sticker: (idea.sticker || "").slice(0, 500),
    sketch: /hand|sketch|doodle|pencil|ink|marker|wobbl/i.test(idea.style), status: "proposed", source: `planner (run ${runId})`,
    added: new Date().toISOString().slice(0, 10), note: (idea.why || "").slice(0, 300) })
  await saveLooks(list)
}

export async function getLookStats(): Promise<LookStats> {
  return (await store().get("looks/stats.json", { type: "json" }) as LookStats | null) || {}
}
export async function countLook(key: string | undefined, field: "shown" | "picked") {
  if (!key) return
  const st = await getLookStats()
  st[key] = { shown: 0, picked: 0, ...st[key] }
  st[key][field]++
  await store().setJSON("looks/stats.json", st)
}

// ---------- covers ----------
export async function getCovers(base?: string): Promise<Cover[]> {
  let list = (await store().get("covers/index.json", { type: "json" }) as Cover[] | null) || []
  // Seeds saved before 3 Dec's fix may hold a web page instead of the picture: drop them so they're fetched again.
  const seedKeys = new Set((SEED_COVERS as { key: string }[]).map(c => c.key))
  if (base && list.some(c => seedKeys.has(c.key) && !(c as any).verified)) list = list.filter(c => !seedKeys.has(c.key) || (c as any).verified)
  // Seed pictures (public/makeplans/seed/, listed in seed-covers.json) join the library once each; a deleted seed
  // stays deleted (covers/removed.json).
  const removed = new Set((await store().get("covers/removed.json", { type: "json" }) as string[] | null) || [])
  const missing = (SEED_COVERS as Omit<Cover, "active" | "added" | "used">[]).filter(c => !removed.has(c.key) && !list.some(x => x.key === c.key))
  // Fetched from the deploy that's asking (a preview has files the live site doesn't), and only kept if it's a JPEG.
  if (!missing.length || !base) return list
  for (const c of missing.slice(0, 8)) { // a few per call, so no single request runs long
    const r = await fetch(`${base}/makeplans/seed/${c.key}.jpg`).catch(() => null)
    const data = r?.ok ? new Uint8Array(await r.arrayBuffer()) : null
    if (!data || data[0] !== 0xff || data[1] !== 0xd8) continue
    await store().set(`covers/${c.key}.jpg`, data.buffer as ArrayBuffer)
    list.push({ ...c, active: true, added: new Date().toISOString().slice(0, 10), used: 0, verified: true } as Cover)
  }
  await store().setJSON("covers/index.json", list)
  return list
}
export async function addCover(meta: Partial<Cover>, jpeg: Uint8Array) {
  if (!meta.title) throw new Error("Give the picture a title.")
  if (jpeg.length < 1000 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("Upload a JPEG picture.")
  const list = await getCovers()
  let key = slug(meta.title), n = 2
  while (list.some(c => c.key === key)) key = `${slug(meta.title)}-${n++}`
  await store().set(`covers/${key}.jpg`, jpeg.buffer.slice(jpeg.byteOffset, jpeg.byteOffset + jpeg.byteLength) as ArrayBuffer)
  const c: Cover = {
    key, title: String(meta.title).slice(0, 60), description: String(meta.description || "").slice(0, 300),
    tags: (Array.isArray(meta.tags) ? meta.tags : String(meta.tags || "").split(",")).map(t => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 12),
    focus_x: clamp(meta.focus_x, 0.5), focus_y: clamp(meta.focus_y, 0.5), active: true, added: new Date().toISOString().slice(0, 10), used: 0,
    rights: String(meta.rights || "").slice(0, 200),
  }
  await store().setJSON("covers/index.json", [...list, c])
  return c
}
export async function updateCover(key: string, patch: Partial<Cover>) {
  const list = await getCovers()
  const c = list.find(x => x.key === key)
  if (!c) throw new Error("No such picture.")
  if ("active" in patch) c.active = Boolean(patch.active)
  for (const k of ["title", "description", "rights"] as const) if (typeof patch[k] === "string") (c as any)[k] = patch[k]!.slice(0, 300)
  if (patch.tags) c.tags = (Array.isArray(patch.tags) ? patch.tags : String(patch.tags).split(",")).map(t => String(t).trim().toLowerCase()).filter(Boolean)
  if (patch.focus_x != null) c.focus_x = clamp(patch.focus_x, 0.5)
  if (patch.focus_y != null) c.focus_y = clamp(patch.focus_y, 0.5)
  if (typeof (patch as any).usedBump === "number") c.used = (c.used || 0) + (patch as any).usedBump
  await store().setJSON("covers/index.json", list)
  return c
}
export async function deleteCover(key: string) {
  const removed = (await store().get("covers/removed.json", { type: "json" }) as string[] | null) || []
  await store().setJSON("covers/removed.json", [...new Set([...removed, key])])
  await store().setJSON("covers/index.json", (await getCovers()).filter(c => c.key !== key))
  await store().delete(`covers/${key}.jpg`)
}
export async function coverFile(key: string) {
  return /^[a-z0-9-]{1,48}$/.test(key) ? await store().get(`covers/${key}.jpg`, { type: "arrayBuffer" }) : null
}
const clamp = (v: unknown, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d }
