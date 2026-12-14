// Best-effort limit on calls that spend the Groq quota. Counts live in one server instance's memory,
// so it slows casual abuse; a firewall rule on the host is the stronger control.
const WINDOW_MS = 60_000;
export const MAX_PER_WINDOW = 10;
const hits = new Map();

export function allowRequest(request, now = Date.now()) {
  const client = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const recent = (hits.get(client) ?? []).filter((time) => now - time < WINDOW_MS);
  const allowed = recent.length < MAX_PER_WINDOW;
  if (allowed) recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(client, recent);
  return allowed;
}
