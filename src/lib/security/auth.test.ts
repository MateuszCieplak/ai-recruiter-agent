import { beforeEach, describe, expect, it } from "vitest";
import { createSessionValue, parseBearer, verifySessionValue, verifyToken, sessionSetCookie } from "./auth";
import { API_TOKEN, EXPIRED_TOKEN, setTestEnv, WEB_TOKEN } from "./test-helpers";

beforeEach(() => setTestEnv());

describe("verifyToken", () => {
  it("akceptuje poprawny token api", () => {
    expect(verifyToken(API_TOKEN, "api")).toEqual({ id: "t-api", label: "t-api", kind: "api", dailyLimit: 3 });
  });
  it("domyślny limit dzienny 200", () => {
    expect(verifyToken(WEB_TOKEN, "web")?.dailyLimit).toBe(200);
  });
  it("odrzuca zły token", () => {
    expect(verifyToken("mkm_wrong-token-DDDDDDDDDDDDDDDDDDDDDD", "api")).toBeNull();
    expect(verifyToken("", "api")).toBeNull();
    expect(verifyToken(undefined, "api")).toBeNull();
    expect(verifyToken("x".repeat(5000), "api")).toBeNull();
  });
  it("odrzuca wygasły token", () => {
    expect(verifyToken(EXPIRED_TOKEN, "api")).toBeNull();
  });
  it("odrzuca token złego rodzaju", () => {
    expect(verifyToken(WEB_TOKEN, "api")).toBeNull();
    expect(verifyToken(API_TOKEN, "web")).toBeNull();
  });
  it("niepoprawne ACCESS_TOKENS ⇒ nikt nie przechodzi", () => {
    process.env.ACCESS_TOKENS = "{not json";
    expect(verifyToken(API_TOKEN, "api")).toBeNull();
    process.env.ACCESS_TOKENS = JSON.stringify([{ label: "a", kind: "api", sha256: "zz" }]);
    expect(verifyToken(API_TOKEN, "api")).toBeNull();
  });
});

describe("parseBearer", () => {
  it("parsuje nagłówek", () => {
    expect(parseBearer(`Bearer ${API_TOKEN}`)).toBe(API_TOKEN);
    expect(parseBearer(`bearer ${API_TOKEN}`)).toBe(API_TOKEN);
    expect(parseBearer(`Basic abc`)).toBeNull();
    expect(parseBearer(null)).toBeNull();
  });
});

describe("sesja", () => {
  it("poprawnie podpisana sesja przechodzi", () => {
    const v = createSessionValue("t-web");
    expect(verifySessionValue(v)?.label).toBe("t-web");
  });
  it("manipulacja payloadem lub podpisem jest wykrywana", () => {
    const v = createSessionValue("t-web");
    const [data, sig] = v.split(".");
    const forged = Buffer.from(JSON.stringify({ label: "t-web", exp: 9999999999 })).toString("base64url");
    expect(verifySessionValue(`${forged}.${sig}`)).toBeNull();
    const badSig = sig.slice(0, -2) + (sig.endsWith("AA") ? "BB" : "AA");
    expect(verifySessionValue(`${data}.${badSig}`)).toBeNull();
    expect(verifySessionValue("garbage")).toBeNull();
    expect(verifySessionValue("")).toBeNull();
  });
  it("inny sekret ⇒ odrzucenie", () => {
    const v = createSessionValue("t-web");
    process.env.SESSION_SECRET = "y".repeat(48);
    expect(verifySessionValue(v)).toBeNull();
  });
  it("wygasła sesja (po 12 h) jest odrzucana", () => {
    const now = Date.now();
    const v = createSessionValue("t-web", now);
    expect(verifySessionValue(v, now + 11 * 3600 * 1000)).not.toBeNull();
    expect(verifySessionValue(v, now + 12 * 3600 * 1000 + 1000)).toBeNull();
  });
  it("sesja dla etykiety tokenu api lub usuniętego tokenu jest odrzucana", () => {
    expect(verifySessionValue(createSessionValue("t-api"))).toBeNull();
    expect(verifySessionValue(createSessionValue("ghost"))).toBeNull();
  });
  it("brak SESSION_SECRET ⇒ wyjątek (fail closed)", () => {
    delete process.env.SESSION_SECRET;
    expect(() => createSessionValue("t-web")).toThrow();
  });
  it("atrybuty ciasteczka", () => {
    const c = sessionSetCookie("abc");
    expect(c).toMatch(/^session=abc; /);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Strict");
    expect(c).toContain("Path=/");
    expect(c).toContain("Max-Age=43200");
  });
});
