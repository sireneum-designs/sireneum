// What every Sireneum app costs this month, for the desktop dashboard (GET /api/costs, read-only key).
// Sources: Netlify (production deploys per site; NETLIFY_API_TOKEN), Neon (each project's month; NEON_API_KEY),
// the Make Plans cost ledger (Anthropic, drawing time) and each Make Plans app's traffic meter.
// Two numbers per app, as on the Make Plans admin page: value (list/plan rates) and out of pocket (past what's paid).
import { getStore } from "@netlify/blobs"
import { RATES, month, ledger, setupUse, valueOf, outOfPocket, shareOf, appNetlify, meterMonth, type Use } from "./cost.mts"

const store = () => getStore({ name: "makeplans", consistency: "strong" })

// Known apps: Netlify site name ↔ Neon project. Anything else on Netlify shows under "Other sites".
const APPS = [
  { key: "yourmom", name: "Your Mom", group: "Planning apps", netlify: "yourmoms", neon: "still-rain-14372863" },
  { key: "goldenish", name: "Goldenish", group: "Planning apps", netlify: "goldenish", neon: "wild-dust-05135354" },
  { key: "makeplans-demo", name: "Make Plans demo", group: "Planning apps", netlify: "makeplans-demo", neon: "still-tooth-15992433" },
  { key: "sireneum", name: "sireneum.com", group: "Sireneum", netlify: "sireneum" },
  { key: "sireneum-portal", name: "Portal", group: "Sireneum", netlify: "sireneum-portal" },
  { key: "nonowgo", name: "No Now Go", group: "Other sites", netlify: "nonowgo" },
]

async function netlifyApi(p: string) {
  const t = process.env.NETLIFY_API_TOKEN
  if (!t) return null
  const r = await fetch(`https://api.netlify.com/api/v1${p}`, { headers: { authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(8000) }).catch(() => null)
  return r?.ok ? r.json() : null
}
async function neonApi(p: string) {
  const k = process.env.NEON_API_KEY
  if (!k) return null
  const r = await fetch(`https://console.neon.tech/api/v2${p}`, { headers: { authorization: `Bearer ${k}`, accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null)
  return r?.ok ? r.json() : null
}

/** This month's production deploys for one site (each is 15 credits). */
async function deploysThisMonth(siteId: string, m: string) {
  const list = (await netlifyApi(`/sites/${siteId}/deploys?production=true&per_page=100`)) as any[] | null
  if (!list) return null
  return list.filter(d => String(d.created_at || "").startsWith(m) && d.state === "ready").length
}
async function neonMonth(projectId: string) {
  const p = (await neonApi(`/projects/${projectId}`))?.project
  if (!p) return null
  const branches = (await neonApi(`/projects/${projectId}/branches`))?.branches || []
  const storageGb = Math.max(p.synthetic_storage_size || 0, branches.reduce((t: number, b: any) => t + (b.logical_size || 0), 0)) / 1e9
  const cuHours = (p.compute_time_seconds || 0) / 3600, transferGb = (p.data_transfer_bytes || 0) / 1e9
  const F = RATES.neon.perProject, L = RATES.neon.launchEquivalent
  return { cuHours, storageGb, transferGb, pctCompute: (cuHours / F.cuHours) * 100, pctStorage: (storageGb / F.storageGb) * 100,
    valueUsd: cuHours * L.cuHour + storageGb * L.gbMonth }
}

export async function ecosystem() {
  const m = month()
  const sites = ((await netlifyApi("/sites?per_page=100")) as any[] | null) || []
  const neonProjects = ((await neonApi(`/projects?limit=100${process.env.NEON_ORG_ID ? `&org_id=${process.env.NEON_ORG_ID}` : ""}`))?.projects || []) as any[]

  // Make Plans client apps: one line per launched run, with its setup costs.
  const { blobs } = await store().list({ prefix: "subs/" })
  const runs = (await Promise.all(blobs.map(b => store().get(b.key, { type: "json" }) as Promise<any>))).filter(s => s && !s.archived)
  const usage = new Map<string, any>()
  for (const b of (await store().list({ prefix: "inbox/usage/" })).blobs) {
    const u = await store().get(b.key, { type: "json" }) as any
    if (u && (!usage.has(u.site) || String(u.day) > String(usage.get(u.site).day))) usage.set(u.site, u)
  }

  type Line = { key: string, name: string, group: string, site?: string, url?: string, deploys: number | null, credits: number, trafficEstimated: boolean,
    anthropicUsd: number, neon: Awaited<ReturnType<typeof neonMonth>>, use: Use, value?: number, outOfPocket?: number }
  const lines: Line[] = []
  const siteById = new Map(sites.map(s => [s.id, s])), siteByName = new Map(sites.map(s => [s.name, s]))
  const claimed = new Set<string>(), claimedNeon = new Set<string>()

  async function line(key: string, name: string, group: string, site: any, neonId: string | undefined, extra: { anthropicUsd?: number, credits?: number, metered?: boolean } = {}) {
    const deploys = site ? await deploysThisMonth(site.id, m) : null
    const neon = neonId ? await neonMonth(neonId) : null
    const credits = (deploys || 0) * RATES.netlify.deploy + (extra.credits || 0)
    const use: Use = { anthropicUsd: extra.anthropicUsd || 0, credits, neonValueUsd: neon?.valueUsd || 0 }
    lines.push({ key, name, group, site: site?.name, url: site?.ssl_url || site?.url, deploys, credits, trafficEstimated: Boolean(extra.metered),
      anthropicUsd: use.anthropicUsd, neon, use })
  }

  // Claim sites and databases first, then look everything up in parallel.
  const clientRuns = runs.filter(r => r.site?.netlify || r.site?.neon || (r.versions || []).length)
  for (const r of clientRuns) { if (r.site?.netlify) claimed.add(r.site.netlify); if (r.site?.neon) claimedNeon.add(r.site.neon) }
  for (const a of APPS) { const st = siteByName.get(a.netlify); if (st) claimed.add(st.id); if (a.neon) claimedNeon.add(a.neon) }
  await Promise.all([
    ...clientRuns.map(async (s) => {
    const entries = await ledger(s.id)
    const setup = setupUse(entries, m)
    const meter = usage.get(s.site?.betaSite)?.meter
    const traffic = appNetlify((await meterMonth(s.site?.betaSite, meter)) || undefined)
    await line(`run-${s.num || s.id}`, `${s.answers?.name || "(unnamed)"}${s.status === "live" ? "" : ` (${s.status})`}`, "Make Plans clients",
      s.site?.netlify ? siteById.get(s.site.netlify) : null, s.site?.neon, { anthropicUsd: setup.anthropicUsd, credits: setup.credits + (traffic?.credits || 0), metered: Boolean(traffic) })
    }),
    ...APPS.map(a => line(a.key, a.name, a.group, siteByName.get(a.netlify), a.neon)),
    ...sites.filter(s => !claimed.has(s.id)).map(s => line(s.name, s.name, "Other sites", s, undefined)),
    ...neonProjects.filter(p => !claimedNeon.has(p.id)).map(p => line(`neon-${p.id}`, `${p.name} (database only)`, "Other sites", null, p.id)),
  ])

  const total: Use = lines.reduce((t, l) => ({ anthropicUsd: t.anthropicUsd + l.use.anthropicUsd, credits: t.credits + l.use.credits, neonValueUsd: t.neonValueUsd + l.use.neonValueUsd }), { anthropicUsd: 0, credits: 0, neonValueUsd: 0 })
  const oop = outOfPocket(total)
  for (const l of lines) { l.value = valueOf(l.use); l.outOfPocket = shareOf(l.use, total, oop) }
  const result = {
    month: m, at: new Date().toISOString(),
    sources: { netlify: Boolean(process.env.NETLIFY_API_TOKEN && sites.length), neon: Boolean(process.env.NEON_API_KEY && neonProjects.length) },
    rates: RATES,
    total: { ...total, value: valueOf(total), outOfPocket: oop.usd, anthropicOver: oop.anthropicOver, netlifyOver: oop.netlifyOver, packs: oop.packs,
      fixed: [{ name: "Netlify Personal", usd: RATES.netlify.monthlyFee }],
      neonBusiestPct: Math.max(0, ...lines.map(l => l.neon?.pctCompute || 0)) },
    lines: lines.sort((a, b) => (b.value || 0) - (a.value || 0)),
  }
  await store().setJSON(`ecosystem/${m}.json`, result)
  return result
}

/** The cached snapshot when it's under an hour old (refresh=true forces a new one). */
export async function ecosystemCached(refresh = false) {
  const m = month()
  const prev = await store().get(`ecosystem/${m}.json`, { type: "json" }) as any
  if (!refresh && prev && Date.now() - Date.parse(prev.at) < 3_600_000) return prev
  return ecosystem()
}
export async function ecosystemHistory() {
  const { blobs } = await store().list({ prefix: "ecosystem/" })
  const all = await Promise.all(blobs.map(b => store().get(b.key, { type: "json" }) as Promise<any>))
  return all.filter(Boolean).map(r => ({ month: r.month, value: r.total.value, outOfPocket: r.total.outOfPocket, credits: r.total.credits, anthropicUsd: r.total.anthropicUsd }))
    .sort((a, b) => a.month.localeCompare(b.month))
}
