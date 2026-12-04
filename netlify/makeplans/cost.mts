// What each Make Plans run costs: setup (drawing, launch) and ongoing (the app while it's used).
// Exact where the service tells us (Anthropic tokens, deploys we run, Neon per-project usage); estimated where it
// doesn't (Netlify only reports usage for the whole team, so app traffic is counted by the app itself).
// Edit RATES when a plan or price changes. Figures checked 3 Dec 2026.
import { getStore } from "@netlify/blobs"

export const RATES = {
  checked: "2026-12-03",
  anthropic: {
    // USD per million tokens. Covered by the Claude Max plan's monthly API allowance, shown as its dollar value.
    includedMonthlyUsd: 100,
    models: {
      "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
      "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
      "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
    } as Record<string, { input: number, output: number, cacheWrite: number, cacheRead: number }>,
  },
  netlify: {
    plan: "Personal: $9/month, 1,000 credits",
    includedCredits: 1000,
    usdPerCredit: 0.01, // add-on pack: 500 credits for $5
    monthlyFee: 9, // paid anyway
    valuePerCredit: 0.009, // a credit's share of the $9 plan ($9 / 1,000)
    pack: { credits: 500, usd: 5 }, // what going over costs, bought whole
    deploy: 15, // credits per production deploy
    computeGbHour: 10, // credits per GB-hour
    bandwidthGb: 20, // credits per GB
    requests10k: 2, // credits per 10,000 requests
    functionGb: 1, // memory a Netlify function runs with (GB)
    // Each app open loads the page and its files (no offline cache yet). Rough, for the estimate only.
    perOpen: { requests: 12, bytes: 180_000 },
  },
  neon: {
    plan: "Free plan",
    perProject: { cuHours: 100, storageGb: 1, transferGb: 5 }, // free allowance per project per month
    launchEquivalent: { cuHour: 0.106, gbMonth: 0.35 }, // what the same use would cost on the paid Launch plan
  },
}

export type CostEntry =
  | { kind: "anthropic", step: string, model: string, input: number, output: number, cacheRead: number, cacheWrite: number, at: string }
  | { kind: "compute", fn: string, ms: number, at: string }
  | { kind: "deploy", count: number, note: string, at: string }
  | { kind: "email", count: number, note: string, at: string }

const store = () => getStore({ name: "makeplans", consistency: "strong" })
const rand = () => Math.random().toString(36).slice(2, 8)

/** Adds entries to a run's ledger (one blob each, so parallel drawings never overwrite each other). */
export async function recordCost(id: string, entries: CostEntry[]) {
  if (!entries.length) return
  try { await store().setJSON(`cost/${id}/${Date.now()}-${rand()}.json`, { entries }) } catch (e) { console.warn("cost not saved", e) }
}

export async function ledger(id: string): Promise<CostEntry[]> {
  const { blobs } = await store().list({ prefix: `cost/${id}/` })
  const all = await Promise.all(blobs.map(b => store().get(b.key, { type: "json" }) as Promise<any>))
  return all.flatMap(x => x?.entries || [])
}

const usdTokens = (e: Extract<CostEntry, { kind: "anthropic" }>) => {
  const r = RATES.anthropic.models[e.model] || RATES.anthropic.models[Object.keys(RATES.anthropic.models).find(k => e.model.startsWith(k)) || ""] || RATES.anthropic.models["claude-sonnet-5-5"]
  return (e.input * r.input + e.output * r.output + e.cacheRead * r.cacheRead + e.cacheWrite * r.cacheWrite) / 1e6
}
const credits = { compute: (ms: number) => (ms / 3.6e6) * RATES.netlify.functionGb * RATES.netlify.computeGbHour }

/** Setup cost from the ledger. */
export function setupCost(entries: CostEntry[]) {
  const a = { tokensIn: 0, tokensOut: 0, usd: 0, calls: 0 }, n = { deploys: 0, computeMs: 0, credits: 0 }
  let emails = 0
  for (const e of entries) {
    if (e.kind === "anthropic") { a.calls++; a.tokensIn += e.input + e.cacheRead + e.cacheWrite; a.tokensOut += e.output; a.usd += usdTokens(e) }
    if (e.kind === "compute") n.computeMs += e.ms
    if (e.kind === "deploy") n.deploys += e.count
    if (e.kind === "email") emails += e.count
  }
  n.credits = n.deploys * RATES.netlify.deploy + credits.compute(n.computeMs)
  return { anthropic: a, netlify: { ...n, usd: n.credits * RATES.netlify.usdPerCredit }, emails, usd: a.usd + n.credits * RATES.netlify.usdPerCredit }
}

/** Ongoing Netlify estimate from an app's own meter (totals since launch). */
export function appNetlify(meter: { requests?: number, fnMs?: number, bytesOut?: number, opens?: number } | undefined) {
  if (!meter) return null
  const N = RATES.netlify, opens = meter.opens || 0
  const requests = (meter.requests || 0) + opens * N.perOpen.requests
  const gb = ((meter.bytesOut || 0) + opens * N.perOpen.bytes) / 1e9
  const c = (requests / 1e4) * N.requests10k + gb * N.bandwidthGb + credits.compute(meter.fnMs || 0)
  return { requests, gb, fnMs: meter.fnMs || 0, credits: c, usd: c * N.usdPerCredit, estimate: true }
}

/** Neon: this month's use for one project (free plan reports the current period only, so months are snapshotted). */
export async function neonProject(projectId: string) {
  const key = process.env.NEON_API_KEY
  if (!key || !projectId) return null
  const get = (p: string) => fetch(`https://console.neon.tech/api/v2${p}`, { headers: { authorization: `Bearer ${key}`, accept: "application/json" }, signal: AbortSignal.timeout(8000) })
    .then(r => r.ok ? r.json() : null).catch(() => null) as Promise<any>
  const p = (await get(`/projects/${projectId}`))?.project
  if (!p) return null
  const branches = (await get(`/projects/${projectId}/branches`))?.branches || []
  const storageBytes = Math.max(p.synthetic_storage_size || 0, branches.reduce((t: number, b: any) => t + (b.logical_size || 0), 0))
  const snap = {
    period: String(p.consumption_period_start || "").slice(0, 7) || new Date().toISOString().slice(0, 7),
    cuHours: (p.compute_time_seconds || 0) / 3600,
    activeHours: (p.active_time_seconds || 0) / 3600,
    transferGb: (p.data_transfer_bytes || 0) / 1e9,
    storageGb: storageBytes / 1e9,
    at: new Date().toISOString(),
  }
  await store().setJSON(`neon/${projectId}/${snap.period}.json`, snap)
  return snap
}
export async function neonHistory(projectId: string) {
  const { blobs } = await store().list({ prefix: `neon/${projectId}/` })
  return (await Promise.all(blobs.map(b => store().get(b.key, { type: "json" }) as Promise<any>))).filter(Boolean)
}
export function neonCost(months: { cuHours: number, storageGb: number, transferGb: number, period: string }[]) {
  const L = RATES.neon.launchEquivalent, F = RATES.neon.perProject
  const now = months.slice().sort((a, b) => a.period.localeCompare(b.period)).at(-1)
  const total = months.reduce((t, m) => ({ cuHours: t.cuHours + m.cuHours, transferGb: t.transferGb + m.transferGb }), { cuHours: 0, transferGb: 0 })
  return {
    usd: 0,
    thisMonth: now ? { ...now, pctCompute: (now.cuHours / F.cuHours) * 100, pctStorage: (now.storageGb / F.storageGb) * 100, pctTransfer: (now.transferGb / F.transferGb) * 100 } : null,
    total,
    launchEquivalentUsd: total.cuHours * L.cuHour + (now?.storageGb || 0) * L.gbMonth * months.length,
  }
}

// ---------- value vs out of pocket ----------
// Value: what an app uses, priced at list or plan rates, whether or not a subscription already covers it.
// Out of pocket: only what goes past what's already paid for (Anthropic over the monthly allowance, Netlify credit
// packs past 1,000 a month, Neon past its free plan). Allowances are shared by every app, so an app's share of any
// overage is its share of that month's use.
export const month = (at?: string) => String(at || new Date().toISOString()).slice(0, 7)
export type Use = { anthropicUsd: number, credits: number, neonValueUsd: number }
export const valueOf = (u: Use) => u.anthropicUsd + u.credits * RATES.netlify.valuePerCredit + u.neonValueUsd
export function setupUse(entries: CostEntry[], inMonth?: string): Use {
  const c = setupCost(inMonth ? entries.filter(e => month(e.at) === inMonth) : entries)
  return { anthropicUsd: c.anthropic.usd, credits: c.netlify.credits, neonValueUsd: 0 }
}
export function outOfPocket(total: Use) {
  const A = RATES.anthropic, N = RATES.netlify
  const anthropicOver = Math.max(0, total.anthropicUsd - A.includedMonthlyUsd)
  const creditsOver = Math.max(0, total.credits - N.includedCredits)
  const packs = Math.ceil(creditsOver / N.pack.credits)
  return { anthropicOver, creditsOver, packs, netlifyOver: packs * N.pack.usd, usd: anthropicOver + packs * N.pack.usd }
}
/** One app's share of the month's out-of-pocket amount: its share of each service's use. */
export function shareOf(app: Use, total: Use, oop: ReturnType<typeof outOfPocket>) {
  return (total.anthropicUsd ? (app.anthropicUsd / total.anthropicUsd) * oop.anthropicOver : 0)
    + (total.credits ? (app.credits / total.credits) * oop.netlifyOver : 0)
}
/** Monthly snapshots of an app's cumulative traffic meter, so a month's use = this month's latest minus last month's. */
export async function meterMonth(site: string, meter: any) {
  if (!site || !meter) return null
  const m = month()
  await store().setJSON(`meter/${site}/${m}.json`, { ...meter, at: new Date().toISOString() })
  const { blobs } = await store().list({ prefix: `meter/${site}/` })
  const prevKey = blobs.map(b => b.key).filter(k => k < `meter/${site}/${m}.json`).sort().at(-1)
  const prev = prevKey ? await store().get(prevKey, { type: "json" }) as any : null
  const d = (k: string) => Math.max(0, (Number(meter[k]) || 0) - (Number(prev?.[k]) || 0))
  return { requests: d("requests"), fnMs: d("fnMs"), bytesOut: d("bytesOut"), opens: d("opens") }
}
