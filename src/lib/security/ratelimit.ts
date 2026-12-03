import type { RedisLike } from "../redis";
import { secondsUntilUtcMidnight, utcDay } from "./config";

export type LimitResult = { ok: true; count: number } | { ok: false; count: number; retryAfter: number };

/**
 * Licznik okna stałego (fixed window) na interfejsie RedisLike: INCRBY + EXPIRE przy pierwszym
 * trafieniu. Klucz zawiera numer okna, więc nawet bez TTL licznik nie „przecieka” do kolejnego okna.
 * Każde wywołanie liczy się jako próba (także odrzucone) — atakujący nie zyskuje na ponawianiu.
 */
export async function fixedWindow(
  redis: RedisLike,
  name: string,
  limit: number,
  windowSeconds: number,
  now = Date.now(),
): Promise<LimitResult> {
  const windowMs = windowSeconds * 1000;
  const index = Math.floor(now / windowMs);
  const key = `rl:${name}:${index}`;
  const count = await redis.incrby(key, 1);
  if (count === 1) await redis.expire(key, windowSeconds + 1);
  if (count > limit) {
    const retryAfter = Math.max(1, Math.ceil(((index + 1) * windowMs - now) / 1000));
    return { ok: false, count, retryAfter };
  }
  return { ok: true, count };
}

/** Licznik dobowy (UTC) — reset o północy UTC. */
export async function dailyWindow(
  redis: RedisLike,
  name: string,
  limit: number,
  now = Date.now(),
): Promise<LimitResult> {
  const key = `rl:${name}:${utcDay(now)}`;
  const count = await redis.incrby(key, 1);
  if (count === 1) await redis.expire(key, 48 * 3600);
  if (count > limit) return { ok: false, count, retryAfter: secondsUntilUtcMidnight(now) };
  return { ok: true, count };
}

export const LIMITS = {
  ipPerMinute: 20,
  principalPerMinute: 10,
  loginAttempts: 5,
  loginWindowSeconds: 15 * 60,
} as const;
