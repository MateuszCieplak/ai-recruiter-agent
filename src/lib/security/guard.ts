import { getRedis } from "../redis";
import {
  parseBearer,
  readCookie,
  SESSION_COOKIE,
  SessionConfigError,
  verifySessionValue,
  verifyToken,
  type Principal,
} from "./auth";
import { isBudgetExhausted } from "./budget";
import { errorResponse, logError } from "./errors";
import { dailyWindow, fixedWindow, LIMITS, type LimitResult } from "./ratelimit";
import { getClientIp, isJsonContentType, isSameOrigin } from "./request";

export type GuardResult = { ok: true; principal: Principal } | { ok: false; response: Response };

function rateLimited(r: Extract<LimitResult, { ok: false }>, message?: string): GuardResult {
  return {
    ok: false,
    response: errorResponse("rate_limited", message, { "Retry-After": String(r.retryAfter) }),
  };
}

/**
 * Kolejność: (session: Origin + Content-Type) → auth → rate limit IP → rate limit principal
 * (minutowy i dobowy) → budżet dzienny. Każdy błąd to gotowa odpowiedź JSON {error:{code,message}}.
 * Błędy Redis/konfiguracji ⇒ 503 unavailable (fail closed). Tokenów i ciasteczek nie logujemy.
 */
export async function guardRequest(
  req: Request,
  opts: {
    auth: "bearer" | "session";
    /**
     * false = żądanie techniczne bez wywołania modelu (np. MCP initialize, tools/list):
     * wymaga auth i limitu IP, ale nie zużywa limitów pytań principala ani nie sprawdza budżetu.
     */
    countsAsQuestion?: boolean;
  },
): Promise<GuardResult> {
  try {
    // 1. CSRF dla żądań z ciasteczkiem
    if (opts.auth === "session") {
      if (!isSameOrigin(req)) {
        return { ok: false, response: errorResponse("forbidden", "Nieprawidłowe pochodzenie żądania.") };
      }
      const method = req.method.toUpperCase();
      if (method !== "GET" && method !== "HEAD" && !isJsonContentType(req)) {
        return {
          ok: false,
          response: errorResponse("invalid_input", "Wymagany nagłówek Content-Type: application/json."),
        };
      }
    }

    // 2. Uwierzytelnienie (bez I/O — nieuwierzytelnione żądania nie kosztują zapytań do Redis)
    let principal: Principal | null;
    if (opts.auth === "bearer") {
      principal = verifyToken(parseBearer(req.headers.get("authorization")), "api");
    } else {
      principal = verifySessionValue(readCookie(req, SESSION_COOKIE));
    }
    if (!principal) {
      const headers: Record<string, string> = opts.auth === "bearer" ? { "WWW-Authenticate": "Bearer" } : {};
      return { ok: false, response: errorResponse("unauthorized", undefined, headers) };
    }

    // 3. Limity
    const redis = getRedis();
    const now = Date.now();
    const ip = getClientIp(req);
    const ipRes = await fixedWindow(redis, `ip:${ip}`, LIMITS.ipPerMinute, 60, now);
    if (!ipRes.ok) return rateLimited(ipRes);
    if (opts.countsAsQuestion === false) return { ok: true, principal };
    const pRes = await fixedWindow(redis, `p:${principal.id}`, LIMITS.principalPerMinute, 60, now);
    if (!pRes.ok) return rateLimited(pRes);
    const dRes = await dailyWindow(redis, `pd:${principal.id}`, principal.dailyLimit, now);
    if (!dRes.ok) return rateLimited(dRes, "Dzienny limit zapytań dla tego dostępu został wyczerpany.");

    // 4. Budżet kosztów
    if (await isBudgetExhausted(redis, now)) {
      return { ok: false, response: errorResponse("budget_exhausted") };
    }

    return { ok: true, principal };
  } catch (err) {
    logError(err instanceof SessionConfigError ? "session config" : "guardRequest", err);
    return { ok: false, response: errorResponse("unavailable") };
  }
}
