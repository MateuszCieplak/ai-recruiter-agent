import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setRedisForTests, MemoryRedis, type RedisLike } from "../redis";
import { createSessionValue } from "./auth";
import { recordUsage } from "./budget";
import { guardRequest } from "./guard";
import { fixedWindow } from "./ratelimit";
import { API_TOKEN, makeRequest, setTestEnv, WEB_TOKEN } from "./test-helpers";

const URL_ = "https://app.example.com/api/v1/chat";

function bearer(ip = "203.0.113.7") {
  return makeRequest(URL_, {
    headers: { authorization: `Bearer ${API_TOKEN}`, "x-forwarded-for": ip, "content-type": "application/json" },
  });
}

async function errorCode(res: Response) {
  return ((await res.json()) as { error: { code: string } }).error.code;
}

beforeEach(() => {
  setTestEnv();
  __setRedisForTests(new MemoryRedis());
});
afterEach(() => {
  vi.useRealTimers();
  __setRedisForTests(null);
});

describe("guardRequest — auth", () => {
  it("brak tokenu ⇒ 401", async () => {
    const r = await guardRequest(makeRequest(URL_), { auth: "bearer" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(401);
      expect(await errorCode(r.response)).toBe("unauthorized");
    }
  });
  it("poprawny Bearer ⇒ principal", async () => {
    const r = await guardRequest(bearer(), { auth: "bearer" });
    expect(r.ok && r.principal.id).toBe("t-api");
  });
  it("token web jako Bearer ⇒ 401", async () => {
    const req = makeRequest(URL_, { headers: { authorization: `Bearer ${WEB_TOKEN}` } });
    const r = await guardRequest(req, { auth: "bearer" });
    expect(!r.ok && r.response.status).toBe(401);
  });
});

describe("guardRequest — sesja", () => {
  const cookie = () => `session=${createSessionValue("t-web")}`;
  it("zgodny Origin + ciasteczko ⇒ ok", async () => {
    const req = makeRequest("https://app.example.com/api/chat", {
      headers: { origin: "https://app.example.com", cookie: cookie(), "content-type": "application/json" },
    });
    const r = await guardRequest(req, { auth: "session" });
    expect(r.ok && r.principal.kind).toBe("web");
  });
  it("obcy Origin ⇒ 403", async () => {
    const req = makeRequest("https://app.example.com/api/chat", {
      headers: { origin: "https://evil.example", cookie: cookie(), "content-type": "application/json" },
    });
    const r = await guardRequest(req, { auth: "session" });
    expect(!r.ok && r.response.status).toBe(403);
  });
  it("brak Origin ⇒ 403", async () => {
    const req = makeRequest("https://app.example.com/api/chat", {
      headers: { cookie: cookie(), "content-type": "application/json" },
    });
    const r = await guardRequest(req, { auth: "session" });
    expect(!r.ok && r.response.status).toBe(403);
  });
  it("zły Content-Type ⇒ 400", async () => {
    const req = makeRequest("https://app.example.com/api/chat", {
      headers: { origin: "https://app.example.com", cookie: cookie(), "content-type": "text/plain" },
    });
    const r = await guardRequest(req, { auth: "session" });
    expect(!r.ok && r.response.status).toBe(400);
  });
});

describe("rate limit", () => {
  it("fixedWindow: limit i Retry-After", async () => {
    const redis = new MemoryRedis();
    const t = 1_700_000_010_000;
    for (let i = 0; i < 5; i++) expect((await fixedWindow(redis, "x", 5, 60, t)).ok).toBe(true);
    const r = await fixedWindow(redis, "x", 5, 60, t);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.retryAfter).toBeGreaterThan(0);
    // następne okno
    expect((await fixedWindow(redis, "x", 5, 60, t + 60_000)).ok).toBe(true);
  });
  it("per principal 10/min ⇒ 429 z Retry-After", async () => {
    setTestEnv({
      ACCESS_TOKENS: JSON.stringify([
        {
          label: "big",
          kind: "api",
          sha256: (await import("node:crypto")).createHash("sha256").update(API_TOKEN).digest("hex"),
          expires: "2099-01-01T00:00:00Z",
          daily: 1000,
        },
      ]),
    });
    for (let i = 0; i < 10; i++) {
      const r = await guardRequest(bearer(`198.51.100.${i}`), { auth: "bearer" });
      expect(r.ok).toBe(true);
    }
    const r = await guardRequest(bearer("198.51.100.99"), { auth: "bearer" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(429);
      expect(await errorCode(r.response)).toBe("rate_limited");
      expect(Number(r.response.headers.get("Retry-After"))).toBeGreaterThan(0);
    }
  });
  it("per IP 20/min", async () => {
    const redis = new MemoryRedis();
    __setRedisForTests(redis);
    const now = Date.now();
    for (let i = 0; i < 20; i++) await fixedWindow(redis, "ip:203.0.113.7", 20, 60, now);
    const r = await guardRequest(bearer(), { auth: "bearer" });
    expect(!r.ok && r.response.status).toBe(429);
  });
  it("limit dzienny z tokenu (daily=3)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T10:00:00Z"));
    for (let i = 0; i < 3; i++) {
      expect((await guardRequest(bearer(), { auth: "bearer" })).ok).toBe(true);
      vi.advanceTimersByTime(61_000);
    }
    const r = await guardRequest(bearer(), { auth: "bearer" });
    expect(!r.ok && r.response.status).toBe(429);
    vi.setSystemTime(new Date("2026-06-02T00:00:01Z"));
    expect((await guardRequest(bearer(), { auth: "bearer" })).ok).toBe(true);
  });

  it("żądania techniczne (countsAsQuestion: false) nie zużywają limitu pytań", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T10:00:00Z"));
    // 15 żądań technicznych z różnych IP — więcej niż limit 10/min i daily=3 principala
    for (let i = 0; i < 15; i++) {
      const r = await guardRequest(bearer(`198.51.100.${i}`), { auth: "bearer", countsAsQuestion: false });
      expect(r.ok).toBe(true);
    }
    // pytania nadal dostępne
    expect((await guardRequest(bearer(), { auth: "bearer" })).ok).toBe(true);
  });

  it("żądania techniczne nadal wymagają auth i podlegają limitowi IP", async () => {
    const noAuth = makeRequest(URL_, { headers: { "content-type": "application/json" } });
    const r = await guardRequest(noAuth, { auth: "bearer", countsAsQuestion: false });
    expect(!r.ok && r.response.status).toBe(401);
    for (let i = 0; i < 20; i++) await guardRequest(bearer(), { auth: "bearer", countsAsQuestion: false });
    const over = await guardRequest(bearer(), { auth: "bearer", countsAsQuestion: false });
    expect(!over.ok && over.response.status).toBe(429);
  });
});

describe("budżet", () => {
  it("recordUsage liczy koszt i blokuje po przekroczeniu", async () => {
    const redis = new MemoryRedis();
    __setRedisForTests(redis);
    await recordUsage("t-api", { input_tokens: 100_000, output_tokens: 100_000 }); // 0.1 + 0.5 = 0.6 USD
    const day = new Date().toISOString().slice(0, 10);
    expect(Number(await redis.get(`budget:${day}`))).toBeCloseTo(0.6);
    expect(Number(await redis.get(`usage:t-api:${day}`))).toBeCloseTo(0.6);
    expect((await guardRequest(bearer(), { auth: "bearer" })).ok).toBe(true);
    await recordUsage("t-api", { input_tokens: 0, output_tokens: 80_000 }); // +0.4 ⇒ 1.0
    const r = await guardRequest(bearer(), { auth: "bearer" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(503);
      expect(await errorCode(r.response)).toBe("budget_exhausted");
    }
  });
  it("ujemne/niepoprawne wartości usage są ignorowane", async () => {
    const redis = new MemoryRedis();
    __setRedisForTests(redis);
    await recordUsage("t-api", { input_tokens: -5_000_000, output_tokens: Number.NaN });
    const day = new Date().toISOString().slice(0, 10);
    expect(await redis.get(`budget:${day}`)).toBeNull();
  });
});

describe("awaria Redis", () => {
  it("wyjątek Redis ⇒ 503 unavailable", async () => {
    const broken: RedisLike = {
      get: async () => {
        throw new Error("down");
      },
      set: async () => {
        throw new Error("down");
      },
      incrby: async () => {
        throw new Error("down");
      },
      incrbyfloat: async () => {
        throw new Error("down");
      },
      expire: async () => {
        throw new Error("down");
      },
      del: async () => {
        throw new Error("down");
      },
    };
    __setRedisForTests(broken);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await guardRequest(bearer(), { auth: "bearer" });
    expect(!r.ok && r.response.status).toBe(503);
    expect(spy.mock.calls.flat().join(" ")).not.toContain(API_TOKEN);
    spy.mockRestore();
  });
  it("produkcja bez konfiguracji Redis ⇒ 503", async () => {
    __setRedisForTests(null);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("KV_REST_API_URL", "");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await guardRequest(bearer(), { auth: "bearer" });
    expect(!r.ok && r.response.status).toBe(503);
    spy.mockRestore();
    vi.unstubAllEnvs();
  });
});
