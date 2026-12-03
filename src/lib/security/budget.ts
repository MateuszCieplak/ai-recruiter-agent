import { getRedis, type RedisLike } from "../redis";
import { getDailyBudgetUsd, getPricing, utcDay } from "./config";

const TTL_SECONDS = 48 * 3600;

export function budgetKey(now = Date.now()): string {
  return `budget:${utcDay(now)}`;
}

export function usageKey(principalId: string, now = Date.now()): string {
  return `usage:${principalId}:${utcDay(now)}`;
}

function sanitizeTokens(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function costUsd(usage: { input_tokens: number; output_tokens: number }): number {
  const { inputPerMTok, outputPerMTok } = getPricing();
  return (
    (sanitizeTokens(usage.input_tokens) * inputPerMTok + sanitizeTokens(usage.output_tokens) * outputPerMTok) /
    1_000_000
  );
}

/** Dolicza koszt wywołania LLM do dziennego budżetu globalnego i per principal (UTC, TTL 48 h). */
export async function recordUsage(
  principalId: string,
  usage: { input_tokens: number; output_tokens: number },
): Promise<void> {
  const cost = costUsd(usage);
  if (cost <= 0) return;
  const redis = getRedis();
  const now = Date.now();
  const gk = budgetKey(now);
  const pk = usageKey(principalId, now);
  await redis.incrbyfloat(gk, cost);
  await redis.expire(gk, TTL_SECONDS);
  await redis.incrbyfloat(pk, cost);
  await redis.expire(pk, TTL_SECONDS);
}

export async function getSpentToday(redis: RedisLike, now = Date.now()): Promise<number> {
  const raw = await redis.get<number | string>(budgetKey(now));
  const n = Number(raw ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export async function isBudgetExhausted(redis: RedisLike, now = Date.now()): Promise<boolean> {
  return (await getSpentToday(redis, now)) >= getDailyBudgetUsd();
}
