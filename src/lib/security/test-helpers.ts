import { createHash } from "node:crypto";

export const API_TOKEN = "mkm_test-api-token-AAAAAAAAAAAAAAAAAAAAAAAA";
export const WEB_TOKEN = "mkm_test-web-token-BBBBBBBBBBBBBBBBBBBBBBBB";
export const EXPIRED_TOKEN = "mkm_test-expired-token-CCCCCCCCCCCCCCCCCCCC";

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

export function setTestEnv(overrides: Record<string, string> = {}) {
  process.env.ACCESS_TOKENS = JSON.stringify([
    { label: "t-api", kind: "api", sha256: sha(API_TOKEN), expires: "2099-01-01T00:00:00Z", daily: 3 },
    { label: "t-web", kind: "web", sha256: sha(WEB_TOKEN), expires: "2099-01-01T00:00:00Z" },
    { label: "t-old", kind: "api", sha256: sha(EXPIRED_TOKEN), expires: "2020-01-01T00:00:00Z" },
  ]);
  process.env.SESSION_SECRET = "x".repeat(48);
  process.env.PROMPT_CANARY = "CANARY-7f3a9c1e5b";
  process.env.DAILY_BUDGET_USD = "1";
  process.env.PRICE_INPUT_PER_MTOK = "1";
  process.env.PRICE_OUTPUT_PER_MTOK = "5";
  for (const [k, v] of Object.entries(overrides)) process.env[k] = v;
}

export function makeRequest(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Request {
  return new Request(url, {
    method: init.method ?? "POST",
    headers: { "x-forwarded-for": "203.0.113.7", ...init.headers },
    body: init.body,
  });
}
