import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { guardRequest, validateQuestion, type Principal } from "@/lib/security";
import { isUpstreamError, runChatTurn } from "./chat-handler";
import { apiError } from "./errors";
import { getSummary } from "./knowledge";

function textResult(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

/** Serwer MCP z narzędziami związanymi z konkretnym (uwierzytelnionym) principalem. */
export function createMcpServer(principal: Principal): McpServer {
  const server = new McpServer({ name: "mateusz-cieplak-recruiter-agent", version: "1.0.0" });

  server.registerTool(
    "ask_candidate",
    {
      title: "Zapytaj kandydata",
      description:
        "Zadaj pytanie agentowi AI reprezentującemu Mateusza Cieplaka (kandydata) w procesie rekrutacji. " +
        "Agent odpowiada w 1. osobie wyłącznie na podstawie profilu kandydata. " +
        "Aby kontynuować rozmowę, przekaż conversation_id z poprzedniej odpowiedzi.",
      inputSchema: {
        question: z.string().describe("Pytanie rekrutera (PL lub EN, maks. 1000 znaków)."),
        conversation_id: z
          .string()
          .max(64)
          .optional()
          .describe("UUID rozmowy zwrócony przez poprzednie wywołanie (opcjonalnie)."),
      },
      outputSchema: {
        answer: z.string(),
        conversation_id: z.string(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ question, conversation_id }) => {
      const q = validateQuestion(question);
      if (!q.ok) return textResult("Niepoprawne pytanie: wymagany tekst o długości 1–1000 znaków.", true);
      try {
        const r = await runChatTurn(principal.id, q.value, conversation_id);
        return {
          content: [{ type: "text" as const, text: r.answer }],
          structuredContent: { answer: r.answer, conversation_id: r.conversation_id },
        };
      } catch (err) {
        if (isUpstreamError(err)) {
          console.error("[mcp] błąd Anthropic API");
          return textResult("Usługa chwilowo niedostępna. Spróbuj ponownie później.", true);
        }
        console.error("[mcp] nieoczekiwany błąd:", err);
        return textResult("Wewnętrzny błąd serwera.", true);
      }
    },
  );

  server.registerTool(
    "get_candidate_summary",
    {
      title: "Podsumowanie kandydata",
      description:
        "Zwraca krótki, statyczny profil Mateusza Cieplaka (sekcja „Podsumowanie” z jego profilu). Nie wywołuje modelu.",
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      try {
        return textResult(getSummary());
      } catch (err) {
        console.error("[mcp] get_candidate_summary:", err);
        return textResult("Podsumowanie jest chwilowo niedostępne.", true);
      }
    },
  );

  return server;
}

/**
 * Czy żądanie MCP wywołuje model (tools/call ask_candidate, także w batchu JSON-RPC)?
 * Tylko takie żądania zużywają limity pytań. Nieczytelne body liczymy zachowawczo jako pytanie.
 */
async function callsAskCandidate(req: Request): Promise<boolean> {
  if (req.method !== "POST") return false;
  try {
    const body: unknown = await req.clone().json();
    const msgs = Array.isArray(body) ? body : [body];
    return msgs.some((m) => {
      const msg = m as { method?: unknown; params?: { name?: unknown } } | null;
      return msg?.method === "tools/call" && msg.params?.name !== "get_candidate_summary";
    });
  } catch {
    return true;
  }
}

/**
 * Obsługa /api/mcp: auth (Bearer) + rate limit przez guardRequest, potem bezstanowy
 * Streamable HTTP (nowy serwer i transport na każde żądanie, odpowiedzi JSON zamiast SSE).
 */
export async function handleMcp(req: Request): Promise<Response> {
  try {
    const guard = await guardRequest(req, {
      auth: "bearer",
      countsAsQuestion: await callsAskCandidate(req),
    });
    if (!guard.ok) return guard.response;

    if (req.method === "GET") {
      // Bezstanowy serwer nie oferuje strumienia SSE inicjowanego przez serwer (dozwolone przez spec MCP).
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32000, message: "Method not allowed." },
          id: null,
        }),
        { status: 405, headers: { Allow: "POST, DELETE", "Content-Type": "application/json" } },
      );
    }

    const server = createMcpServer(guard.principal);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    try {
      return await transport.handleRequest(req);
    } finally {
      await server.close().catch(() => {});
    }
  } catch (err) {
    console.error("[mcp] nieoczekiwany błąd:", err);
    return apiError(500, "internal_error", "Wewnętrzny błąd serwera.");
  }
}
