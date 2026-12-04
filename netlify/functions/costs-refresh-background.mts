// Rebuilds the all-apps cost snapshot (netlify/makeplans/ecosystem.mts). Started by GET /api/costs when the
// snapshot is stale, and by the daily makeplans-costs job.
import { ecosystem } from "../makeplans/ecosystem.mts"
export default async () => { await ecosystem().catch(e => console.error("costs refresh failed", e)) }
