// GET /api/costs: the all-apps cost snapshot for the Sireneum desktop dashboard. Read-only; needs the
// x-costs-key header to match COSTS_READ_KEY. Answers right away with the latest snapshot and refreshes it in the
// background when it's over an hour old (or ?refresh=1).
import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { ecosystemHistory } from "../makeplans/ecosystem.mts"
import { month } from "../makeplans/cost.mts"

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } })
import { timingSafeEqual } from "node:crypto"
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export default async (req: Request) => {
  const want = process.env.COSTS_READ_KEY || ""
  const got = req.headers.get("x-costs-key") || ""
  if (want.length < 20 || !same(got, want)) return json({ error: "not allowed" }, 401)
  const url = new URL(req.url)
  const store = getStore({ name: "makeplans", consistency: "strong" })
  const snap = await store.get(`ecosystem/${month()}.json`, { type: "json" }) as any
  const stale = !snap || Date.now() - Date.parse(snap.at) > 3_600_000 || url.searchParams.get("refresh") === "1"
  if (stale) await fetch(`${url.origin}/.netlify/functions/costs-refresh-background`, { method: "POST" }).catch(() => {})
  return json({ snapshot: snap || null, refreshing: stale, history: await ecosystemHistory() })
}
export const config: Config = { path: "/api/costs" }
