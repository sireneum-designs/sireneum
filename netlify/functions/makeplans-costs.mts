// Daily: snapshot each live app's Neon usage. Neon's free plan only reports the current month, so without this a
// month nobody opened the admin page in would be lost from the running totals.
import { getStore } from "@netlify/blobs"
import { neonProject } from "../makeplans/cost.mts"

export default async () => {
  const store = getStore({ name: "makeplans", consistency: "strong" })
  const { blobs } = await store.list({ prefix: "subs/" })
  for (const b of blobs) {
    const s = await store.get(b.key, { type: "json" }) as any
    if (s?.site?.neon) await neonProject(s.site.neon).catch(() => null)
  }
}

export const config = { schedule: "50 23 * * *" } // just before Neon resets its monthly counters (midnight UTC)
