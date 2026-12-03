import { beforeEach, describe, expect, it, vi } from "vitest";

const { security, runChatTurn } = vi.hoisted(() => ({
  runChatTurn: vi.fn(),
  security: {
    guardRequest: vi.fn(),
    validateQuestion: vi.fn((v: unknown) =>
      typeof v === "string" && v.trim()
        ? { ok: true, value: v.trim() }
        : { ok: false, response: new Response(null, { status: 400 }) },
    ),
  },
}));
vi.mock("@/lib/security", () => security);
vi.mock("./chat-handler", () => ({ runChatTurn, isUpstreamError: () => false }));
vi.mock("./knowledge", () => ({ getSummary: () => "Krótki profil testowy." }));

import { handleMcp } from "./mcp-server";

const principal = { id: "mkm-api", label: "mkm-api", kind: "api" as const, dailyLimit: 200 };

function rpc(body: unknown, method = "POST") {
  return new Request("http://localhost/api/mcp", {
    method,
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      authorization: "Bearer x",
    },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  security.guardRequest.mockResolvedValue({ ok: true, principal });
});

describe("handleMcp", () => {
  it("odrzuca bez auth (odpowiedź z guardRequest)", async () => {
    const denied = new Response(null, { status: 401 });
    security.guardRequest.mockResolvedValue({ ok: false, response: denied });
    const res = await handleMcp(rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }));
    expect(res).toBe(denied);
    expect(security.guardRequest).toHaveBeenCalledWith(expect.any(Request), {
      auth: "bearer",
      countsAsQuestion: false,
    });
  });

  it("tools/call ask_candidate liczy się jako pytanie, get_candidate_summary nie", async () => {
    const denied = new Response(null, { status: 401 });
    security.guardRequest.mockResolvedValue({ ok: false, response: denied });
    await handleMcp(
      rpc({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "ask_candidate", arguments: { question: "x" } } }),
    );
    expect(security.guardRequest).toHaveBeenLastCalledWith(expect.any(Request), {
      auth: "bearer",
      countsAsQuestion: true,
    });
    await handleMcp(
      rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_candidate_summary", arguments: {} } }),
    );
    expect(security.guardRequest).toHaveBeenLastCalledWith(expect.any(Request), {
      auth: "bearer",
      countsAsQuestion: false,
    });
  });

  it("initialize działa w trybie bezstanowym (bez Mcp-Session-Id)", async () => {
    const res = await handleMcp(
      rpc({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } },
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("mcp-session-id")).toBeNull();
    const body = await res.json();
    expect(body.result.serverInfo.name).toBe("mateusz-cieplak-recruiter-agent");
  });

  it("tools/list zwraca dokładnie dwa narzędzia", async () => {
    const res = await handleMcp(rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }));
    const body = await res.json();
    expect(body.result.tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "ask_candidate",
      "get_candidate_summary",
    ]);
  });

  it("get_candidate_summary zwraca podsumowanie bez wywołania LLM", async () => {
    const res = await handleMcp(
      rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_candidate_summary", arguments: {} } }),
    );
    const body = await res.json();
    expect(body.result.content[0].text).toBe("Krótki profil testowy.");
    expect(runChatTurn).not.toHaveBeenCalled();
  });

  it("ask_candidate zwraca tekst i conversation_id w structuredContent", async () => {
    runChatTurn.mockResolvedValue({
      answer: "Mam doświadczenie z MCP.",
      conversation_id: "123e4567-e89b-42d3-a456-426614174000",
      model: "claude-haiku-4-5",
      usage: { input_tokens: 1, output_tokens: 1 },
      blocked: false,
    });
    const res = await handleMcp(
      rpc({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "ask_candidate", arguments: { question: "MCP?" } },
      }),
    );
    const body = await res.json();
    expect(body.result.content[0].text).toBe("Mam doświadczenie z MCP.");
    expect(body.result.structuredContent.conversation_id).toBe("123e4567-e89b-42d3-a456-426614174000");
    expect(runChatTurn).toHaveBeenCalledWith("mkm-api", "MCP?", undefined);
  });

  it("GET ⇒ 405 (brak strumienia SSE w trybie bezstanowym)", async () => {
    const res = await handleMcp(rpc(undefined, "GET"));
    expect(res.status).toBe(405);
  });
});
