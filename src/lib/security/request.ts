/** Pomocnicze funkcje dotyczące żądania HTTP: IP klienta i ochrona CSRF (Origin). */

const IP_RE = /^[0-9A-Fa-f:.]{2,45}$/;

/**
 * IP klienta: pierwszy wpis x-forwarded-for, potem x-real-ip. Na Vercel oba nagłówki
 * ustawia platforma (wartości klienta są nadpisywane). Niepoprawny format ⇒ "unknown"
 * (wszystkie takie żądania dzielą jeden kubełek limitu — fail closed).
 */
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  const candidate = xff ? xff.split(",")[0]?.trim() : req.headers.get("x-real-ip")?.trim();
  return candidate && IP_RE.test(candidate) ? candidate.toLowerCase() : "unknown";
}

function firstHeaderValue(v: string | null): string | null {
  if (!v) return null;
  const first = v.split(",")[0]?.trim();
  return first ? first.toLowerCase() : null;
}

/** Hosty, pod którymi aplikacja jest obsługiwana dla tego żądania. */
function appHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  try {
    hosts.add(new URL(req.url).host.toLowerCase());
  } catch {
    /* ignore */
  }
  const host = firstHeaderValue(req.headers.get("host"));
  if (host) hosts.add(host);
  // X-Forwarded-Host ufamy tylko na Vercelu, gdzie platforma nadpisuje go własną wartością.
  // Za innym proxy klient mógłby go podrobić i obejść kontrolę Origin.
  if (process.env.VERCEL === "1") {
    const fwd = firstHeaderValue(req.headers.get("x-forwarded-host"));
    if (fwd) hosts.add(fwd);
  }
  return hosts;
}

/**
 * CSRF: wymagany nagłówek Origin wskazujący na host aplikacji; dodatkowo odrzucamy
 * Sec-Fetch-Site=cross-site. Brak Origin ⇒ odrzucenie (przeglądarki wysyłają Origin przy POST/DELETE).
 */
export function isSameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return false;
  let originHost: string;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    originHost = u.host.toLowerCase();
  } catch {
    return false;
  }
  return appHosts(req).has(originHost);
}

/** Czy Content-Type to application/json (wymagane dla żądań z ciasteczkiem — CSRF). */
export function isJsonContentType(req: Request): boolean {
  const ct = req.headers.get("content-type");
  return !!ct && ct.split(";")[0].trim().toLowerCase() === "application/json";
}
