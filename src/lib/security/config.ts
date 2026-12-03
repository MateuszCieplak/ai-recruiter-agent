import { z } from "zod";

export const DEFAULT_DAILY_LIMIT = 200;

const tokenEntrySchema = z.object({
  label: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/),
  kind: z.enum(["api", "web"]),
  sha256: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/)
    .transform((s) => s.toLowerCase()),
  expires: z.iso.datetime({ offset: true }),
  daily: z.number().int().positive().max(100_000).default(DEFAULT_DAILY_LIMIT),
});

export type TokenEntry = z.infer<typeof tokenEntrySchema>;

const tokensSchema = z.array(tokenEntrySchema).max(100);

let cache: { raw: string; entries: TokenEntry[] } | null = null;

/**
 * Parsuje ACCESS_TOKENS (JSON). Niepoprawna konfiguracja ⇒ pusta lista (fail closed —
 * nikt się nie uwierzytelni), z logiem bez treści zmiennej.
 */
export function getTokenEntries(): TokenEntry[] {
  const raw = process.env.ACCESS_TOKENS ?? "[]";
  if (cache && cache.raw === raw) return cache.entries;
  let entries: TokenEntry[] = [];
  try {
    const parsed = tokensSchema.safeParse(JSON.parse(raw));
    if (parsed.success) {
      entries = parsed.data;
      const labels = new Set<string>();
      for (const e of entries) {
        if (labels.has(e.label)) throw new Error("duplicate label");
        labels.add(e.label);
      }
    } else {
      console.error("[security] ACCESS_TOKENS: invalid schema");
      entries = [];
    }
  } catch {
    console.error("[security] ACCESS_TOKENS: invalid JSON or duplicate label");
    entries = [];
  }
  cache = { raw, entries };
  return entries;
}

function numberEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function getPricing() {
  return {
    inputPerMTok: numberEnv("PRICE_INPUT_PER_MTOK", 1),
    outputPerMTok: numberEnv("PRICE_OUTPUT_PER_MTOK", 5),
  };
}

export function getDailyBudgetUsd(): number {
  return numberEnv("DAILY_BUDGET_USD", 1);
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Dzień w UTC w formacie YYYY-MM-DD. */
export function utcDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Sekundy do najbliższej północy UTC. */
export function secondsUntilUtcMidnight(now = Date.now()): number {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now) / 1000));
}
