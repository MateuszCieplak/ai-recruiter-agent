import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { guardRequest, recordUsage, validateQuestion } from "@/lib/security";
import { answer, getModel } from "./agent";
import { loadHistory, saveTurn } from "./conversation";
import { finalizeAnswer } from "./greeting";
import { apiError } from "./errors";

/** Maksymalny rozmiar ciała żądania (bajty) – pytanie ma ≤ 1000 znaków. */
const MAX_BODY_BYTES = 16 * 1024;

const ChatBody = z.object({
  message: z.unknown(),
  conversation_id: z.string().max(64).nullish(),
});

export type ChatTurnResult = {
  answer: string;
  conversation_id: string;
  model: string;
  usage: { input_tokens: number; output_tokens: number };
  blocked: boolean;
};

/**
 * Jedna tura rozmowy dla uwierzytelnionego principala (wspólne dla REST, web i MCP).
 * Pytanie musi być już zwalidowane przez validateQuestion.
 */
export async function runChatTurn(
  principalId: string,
  question: string,
  conversationId?: string | null,
): Promise<ChatTurnResult> {
  const conv = await loadHistory(principalId, conversationId);
  const result = await answer(question, conv.history);
  if (!result.blocked) {
    result.text = finalizeAnswer(result.text, question, conv.history.length === 0);
  }
  // Odpowiedź jest już opłacona — błąd zapisu budżetu nie może jej zgubić.
  await recordUsage(principalId, result.usage).catch((err) =>
    console.error("[chat] recordUsage nie powiodło się:", err instanceof Error ? err.message : "unknown"),
  );
  // Zablokowanych odpowiedzi (np. wyciek promptu) nie zapisujemy – nie wracają w kontekście.
  if (!result.blocked) {
    await saveTurn(principalId, conv.conversationId, conv.history, question, result.text);
  }
  return {
    answer: result.text,
    conversation_id: conv.conversationId,
    model: getModel(),
    usage: result.usage,
    blocked: result.blocked,
  };
}

export function isUpstreamError(err: unknown): boolean {
  return err instanceof Anthropic.APIError; // obejmuje też błędy połączenia i timeout
}

export async function handleChat(req: Request, auth: "bearer" | "session"): Promise<Response> {
  try {
    const guard = await guardRequest(req, { auth });
    if (!guard.ok) return guard.response;
    const { principal } = guard;

    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("application/json")) {
      return apiError(400, "invalid_input", "Wymagany nagłówek Content-Type: application/json.");
    }
    const declaredLength = Number(req.headers.get("content-length") ?? "0");
    if (declaredLength > MAX_BODY_BYTES) {
      return apiError(400, "invalid_input", "Żądanie jest zbyt duże.");
    }
    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return apiError(400, "invalid_input", "Żądanie jest zbyt duże.");
    }

    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return apiError(400, "invalid_input", "Niepoprawny JSON.");
    }
    const parsed = ChatBody.safeParse(json);
    if (!parsed.success) {
      return apiError(400, "invalid_input", "Oczekiwano obiektu { message, conversation_id? }.");
    }

    const question = validateQuestion(parsed.data.message);
    if (!question.ok) return question.response;

    const result = await runChatTurn(principal.id, question.value, parsed.data.conversation_id);
    return Response.json(
      {
        answer: result.answer,
        conversation_id: result.conversation_id,
        model: result.model,
        usage: result.usage,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (isUpstreamError(err)) {
      console.error("[chat] błąd Anthropic API:", (err as InstanceType<typeof Anthropic.APIError>).status ?? "connection");
      return apiError(503, "unavailable", "Usługa chwilowo niedostępna. Spróbuj ponownie później.");
    }
    console.error("[chat] nieoczekiwany błąd:", err);
    return apiError(500, "internal_error", "Wewnętrzny błąd serwera.");
  }
}
