import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, { value: unknown; ex?: number }>();
const fakeRedis = {
  get: vi.fn(async (key: string) => {
    const e = store.get(key);
    if (!e) return null;
    // jak Upstash: string z JSON-em wraca zdeserializowany
    try {
      return typeof e.value === "string" ? JSON.parse(e.value) : e.value;
    } catch {
      return e.value;
    }
  }),
  set: vi.fn(async (key: string, value: unknown, opts?: { ex?: number }) => {
    store.set(key, { value, ex: opts?.ex });
    return "OK";
  }),
};
vi.mock("@/lib/redis", () => ({ getRedis: () => fakeRedis }));

import {
  CONVERSATION_TTL_SECONDS,
  MAX_TURNS,
  conversationKey,
  loadHistory,
  saveTurn,
} from "./conversation";

const UUID_RE = /^[0-9a-f-]{36}$/;

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe("conversation", () => {
  it("bez conversation_id tworzy nową rozmowę z UUID", async () => {
    const r = await loadHistory("alice");
    expect(r.conversationId).toMatch(UUID_RE);
    expect(r.history).toEqual([]);
  });

  it("niepoprawny conversation_id ⇒ nowa rozmowa, bez odczytu z Redis", async () => {
    const r = await loadHistory("alice", "conv:bob:../../x");
    expect(r.conversationId).toMatch(UUID_RE);
    expect(fakeRedis.get).not.toHaveBeenCalled();
  });

  it("zapisuje turę z TTL 24 h i odczytuje ją dla tego samego principala", async () => {
    const { conversationId } = await loadHistory("alice");
    await saveTurn("alice", conversationId, [], "Pytanie?", "Odpowiedź.");
    expect(fakeRedis.set).toHaveBeenCalledWith(
      conversationKey("alice", conversationId),
      expect.any(String),
      { ex: CONVERSATION_TTL_SECONDS },
    );
    expect(CONVERSATION_TTL_SECONDS).toBe(86400);
    const r = await loadHistory("alice", conversationId);
    expect(r.conversationId).toBe(conversationId);
    expect(r.history).toEqual([
      { role: "user", content: "Pytanie?" },
      { role: "assistant", content: "Odpowiedź." },
    ]);
  });

  it("izoluje principalów: obcy conversation_id ⇒ nowa, pusta rozmowa", async () => {
    const { conversationId } = await loadHistory("alice");
    await saveTurn("alice", conversationId, [], "Sekret Alice?", "Tak.");
    const r = await loadHistory("mallory", conversationId);
    expect(r.history).toEqual([]);
    expect(r.conversationId).not.toBe(conversationId);
    expect(fakeRedis.get).toHaveBeenLastCalledWith(`conv:mallory:${conversationId}`);
  });

  it(`przycina historię do ${MAX_TURNS} tur`, async () => {
    const { conversationId } = await loadHistory("alice");
    let history = (await loadHistory("alice", conversationId)).history;
    for (let i = 0; i < MAX_TURNS + 3; i++) {
      await saveTurn("alice", conversationId, history, `Q${i}`, `A${i}`);
      history = (await loadHistory("alice", conversationId)).history;
    }
    expect(history).toHaveLength(MAX_TURNS * 2);
    expect(history[0]).toEqual({ role: "user", content: "Q3" });
    expect(history.at(-1)).toEqual({ role: "assistant", content: `A${MAX_TURNS + 2}` });
  });

  it("uszkodzone dane w Redis ⇒ nowa rozmowa", async () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    store.set(conversationKey("alice", id), { value: "{nie-json" });
    const r = await loadHistory("alice", id);
    expect(r.history).toEqual([]);
    expect(r.conversationId).not.toBe(id);
  });
});
