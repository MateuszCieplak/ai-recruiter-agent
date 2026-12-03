import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getTokenEntries, isProduction, type TokenEntry } from "./config";

export type Principal = {
  id: string; // stabilny identyfikator tokenu (label), NIE sam token
  label: string;
  kind: "api" | "web";
  dailyLimit: number;
};

export const SESSION_COOKIE = "session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

/** Dozwolony alfabet tokenu/kodu (base64url + prefiks) i rozsądne limity długości. */
const TOKEN_RE = /^[A-Za-z0-9_\-.~+/=]{16,256}$/;

export class SessionConfigError extends Error {
  constructor() {
    super("SESSION_SECRET is missing or too short");
    this.name = "SessionConfigError";
  }
}

function toPrincipal(e: TokenEntry): Principal {
  return { id: e.label, label: e.label, kind: e.kind, dailyLimit: e.daily };
}

function isExpired(e: TokenEntry, now: number): boolean {
  const t = Date.parse(e.expires);
  return !Number.isFinite(t) || t <= now;
}

/**
 * Weryfikuje token: SHA-256 porównywany stałoczasowo z KAŻDYM wpisem (bez wczesnego wyjścia),
 * potem sprawdzenie rodzaju i daty ważności. Zwraca null przy dowolnym niepowodzeniu.
 */
export function verifyToken(token: unknown, kind: "api" | "web", now = Date.now()): Principal | null {
  if (typeof token !== "string" || !TOKEN_RE.test(token)) return null;
  const digest = createHash("sha256").update(token, "utf8").digest();
  let match: TokenEntry | null = null;
  for (const entry of getTokenEntries()) {
    const expected = Buffer.from(entry.sha256, "hex");
    if (expected.length === digest.length && timingSafeEqual(expected, digest)) {
      match = entry;
    }
  }
  if (!match || match.kind !== kind || isExpired(match, now)) return null;
  return toPrincipal(match);
}

/** Wyciąga token z nagłówka `Authorization: Bearer <token>`. */
export function parseBearer(header: string | null): string | null {
  if (!header) return null;
  const m = /^Bearer[ ]+(\S+)[ ]*$/i.exec(header);
  return m ? m[1] : null;
}

// ---------------------------------------------------------------- sesja web

function getSessionSecret(): Buffer {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new SessionConfigError();
  return Buffer.from(s, "utf8");
}

function sign(data: string): string {
  return createHmac("sha256", getSessionSecret()).update(data).digest("base64url");
}

const payloadSchema = z.object({
  label: z.string().min(1).max(64),
  exp: z.number().int().positive(),
});

/** Tworzy wartość ciasteczka: base64url(JSON {label, exp}) + "." + HMAC-SHA256. */
export function createSessionValue(label: string, now = Date.now()): string {
  const payload = { label, exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS };
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${data}.${sign(data)}`;
}

/**
 * Weryfikuje podpis i ważność ciasteczka, a następnie sprawdza, że token web o tej etykiecie
 * nadal istnieje i nie wygasł (usunięcie tokenu z ACCESS_TOKENS unieważnia sesje).
 * Rzuca SessionConfigError przy braku SESSION_SECRET.
 */
export function verifySessionValue(value: string | null | undefined, now = Date.now()): Principal | null {
  if (!value || value.length > 1024) return null;
  const dot = value.indexOf(".");
  if (dot <= 0 || dot !== value.lastIndexOf(".")) return null;
  const data = value.slice(0, dot);
  const sig = Buffer.from(value.slice(dot + 1), "base64url");
  const expected = Buffer.from(sign(data), "base64url");
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
  let payload: z.infer<typeof payloadSchema>;
  try {
    const parsed = payloadSchema.safeParse(JSON.parse(Buffer.from(data, "base64url").toString("utf8")));
    if (!parsed.success) return null;
    payload = parsed.data;
  } catch {
    return null;
  }
  if (payload.exp * 1000 <= now) return null;
  const entry = getTokenEntries().find((e) => e.label === payload.label && e.kind === "web");
  if (!entry || isExpired(entry, now)) return null;
  return toPrincipal(entry);
}

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

function cookieAttributes(maxAge: number): string {
  const attrs = [`Path=/`, `Max-Age=${maxAge}`, `HttpOnly`, `SameSite=Strict`];
  if (isProduction()) attrs.push("Secure");
  return attrs.join("; ");
}

export function sessionSetCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}; ${cookieAttributes(SESSION_TTL_SECONDS)}`;
}

export function sessionClearCookie(): string {
  return `${SESSION_COOKIE}=; ${cookieAttributes(0)}`;
}
