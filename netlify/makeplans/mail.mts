// Plain-text email to Sireneum (MAKEPLANS_NOTIFY) through Resend, from MAKEPLANS_FROM. Silently skipped if unset.
const env = (k: string): string => (globalThis as any).Netlify?.env?.get(k) ?? process.env[k] ?? ""
export async function notifySireneum(subject: string, text: string) {
  const key = env("RESEND_API_KEY"), from = env("MAKEPLANS_FROM"), to = env("MAKEPLANS_NOTIFY")
  if (!key || !from || !to) { console.log("mail skipped", subject); return false }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: to.split(",").map(s => s.trim()), subject, text }),
  }).catch(() => null)
  return Boolean(r?.ok)
}
