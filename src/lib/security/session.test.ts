import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __setRedisForTests, MemoryRedis } from "../redis";
import { verifySessionValue } from "./auth";
import { handleLogin, handleLogout } from "./session";
import { makeRequest, setTestEnv, WEB_TOKEN, API_TOKEN } from "./test-helpers";

const URL_ = "https://app.example.com/api/session";
const headers = { origin: "https://app.example.com", "content-type": "application/json" };

function login(code: unknown, extra: Record<string, string> = {}) {
  return handleLogin(makeRequest(URL_, { headers: { ...headers, ...extra }, body: JSON.stringify({ code }) }));
}

beforeEach(() => {
  setTestEnv();
  __setRedisForTests(new MemoryRedis());
});
afterEach(() => __setRedisForTests(null));

describe("POST /api/session", () => {
  it("poprawny kod ⇒ 204 + podpisane ciasteczko", async () => {
    const res = await login(WEB_TOKEN);
    expect(res.status).toBe(204);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^session=/);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    const value = setCookie.split(";")[0].slice("session=".length);
    expect(verifySessionValue(value)?.label).toBe("t-web");
  });
  it("token api jako kod ⇒ 401", async () => {
    expect((await login(API_TOKEN)).status).toBe(401);
  });
  it("zły Origin ⇒ 403", async () => {
    expect((await login(WEB_TOKEN, { origin: "https://evil.example" })).status).toBe(403);
  });
  it("niepoprawne body ⇒ 400", async () => {
    expect((await login(123)).status).toBe(400);
    const res = await handleLogin(makeRequest(URL_, { headers, body: "{oops" }));
    expect(res.status).toBe(400);
  });
  it("limit 5 prób / 15 min / IP (także nieudanych)", async () => {
    for (let i = 0; i < 5; i++) expect((await login("mkm_bad-code-XXXXXXXXXXXXXXXXXXXX")).status).toBe(401);
    const res = await login(WEB_TOKEN);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    // inne IP nie jest zablokowane
    expect((await login(WEB_TOKEN, { "x-forwarded-for": "192.0.2.1" })).status).toBe(204);
  });
  it("brak SESSION_SECRET ⇒ 503", async () => {
    delete process.env.SESSION_SECRET;
    const orig = console.error;
    console.error = () => {};
    expect((await login(WEB_TOKEN)).status).toBe(503);
    console.error = orig;
  });
});

describe("DELETE /api/session", () => {
  it("czyści ciasteczko", async () => {
    const res = await handleLogout(makeRequest(URL_, { method: "DELETE", headers }));
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toMatch(/^session=; .*Max-Age=0/);
  });
  it("obcy Origin ⇒ 403", async () => {
    const res = await handleLogout(
      makeRequest(URL_, { method: "DELETE", headers: { origin: "https://evil.example" } }),
    );
    expect(res.status).toBe(403);
  });
});
