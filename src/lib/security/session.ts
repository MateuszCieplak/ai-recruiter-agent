import { z } from "zod";
import { getRedis } from "../redis";
import { createSessionValue, sessionClearCookie, sessionSetCookie, SessionConfigError, verifyToken } from "./auth";
import { errorResponse, logError } from "./errors";
import { fixedWindow, LIMITS } from "./ratelimit";
import { getClientIp, isJsonContentType, isSameOrigin } from "./request";

const MAX_BODY_BYTES = 2048;
const bodySchema = z.object({ code: z.string().min(1).max(512) });

function forbidden() {
  return errorResponse("forbidden", "Nieprawidłowe pochodzenie żądania.");
}

/** POST /api/session — {code} → 204 + ciasteczko sesji. Limit 5 prób / 15 min / IP (każda próba się liczy). */
export async function handleLogin(req: Request): Promise<Response> {
  try {
    if (!isSameOrigin(req)) return forbidden();
    if (!isJsonContentType(req)) {
      return errorResponse("invalid_input", "Wymagany nagłówek Content-Type: application/json.");
    }
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_BODY_BYTES) return errorResponse("invalid_input", "Zbyt duże żądanie.");

    const ip = getClientIp(req);
    const limit = await fixedWindow(getRedis(), `login:${ip}`, LIMITS.loginAttempts, LIMITS.loginWindowSeconds);
    if (!limit.ok) {
      return errorResponse("rate_limited", "Zbyt wiele prób logowania. Spróbuj ponownie później.", {
        "Retry-After": String(limit.retryAfter),
      });
    }

    const raw = await req.text();
    if (raw.length > MAX_BODY_BYTES) return errorResponse("invalid_input", "Zbyt duże żądanie.");
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return errorResponse("invalid_input", "Nieprawidłowy JSON.");
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return errorResponse("invalid_input", "Wymagane pole „code”.");

    const principal = verifyToken(parsed.data.code.trim(), "web");
    if (!principal) return errorResponse("unauthorized", "Nieprawidłowy lub wygasły kod dostępu.");

    const cookie = sessionSetCookie(createSessionValue(principal.label));
    return new Response(null, {
      status: 204,
      headers: { "Set-Cookie": cookie, "Cache-Control": "no-store" },
    });
  } catch (err) {
    logError(err instanceof SessionConfigError ? "session config" : "login", err);
    return errorResponse("unavailable");
  }
}

/** DELETE /api/session — czyści ciasteczko (wymaga zgodnego Origin, by obca strona nie wylogowała). */
export async function handleLogout(req: Request): Promise<Response> {
  if (!isSameOrigin(req)) return forbidden();
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": sessionClearCookie(), "Cache-Control": "no-store" },
  });
}
