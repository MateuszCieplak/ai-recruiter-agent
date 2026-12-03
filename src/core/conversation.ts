import { randomUUID } from "node:crypto";
import { getRedis } from "@/lib/redis";
import type { Turn } from "./agent";

export const CONVERSATION_TTL_SECONDS = 24 * 60 * 60;
/** Maksymalna liczba tur (tura = pytanie + odpowiedź) przechowywanych w historii. */
export const MAX_TURNS = 10;
const MAX_MESSAGES = MAX_TURNS * 2;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidConversationId(id: unknown): id is string {
  return typeof id === "string" && UUID_RE.test(id);
}

export function conversationKey(principalId: string, conversationId: string): string {
  return `conv:${principalId}:${conversationId}`;
}

function parseHistory(raw: unknown): Turn[] | null {
  let value = raw;
  // Upstash domyślnie deserializuje JSON; implementacja w pamięci może zwrócić string.
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(value)) return null;
  const turns: Turn[] = [];
  for (const item of value) {
    if (
      item &&
      typeof item === "object" &&
      (item.role === "user" || item.role === "assistant") &&
      typeof item.content === "string"
    ) {
      turns.push({ role: item.role, content: item.content });
    } else {
      return null;
    }
  }
  return turns;
}

/**
 * Wczytuje historię rozmowy danego principala.
 * Brak / niepoprawny / nieznany / cudzy conversation_id ⇒ nowa rozmowa z nowym UUID (nie błąd).
 * Klucz zawiera principalId, więc inny principal nie odczyta cudzej rozmowy nawet znając jej ID.
 */
export async function loadHistory(
  principalId: string,
  conversationId?: string | null,
): Promise<{ conversationId: string; history: Turn[] }> {
  if (isValidConversationId(conversationId)) {
    const id = conversationId.toLowerCase();
    const raw = await getRedis().get(conversationKey(principalId, id));
    const history = raw == null ? null : parseHistory(raw);
    if (history) return { conversationId: id, history: trim(history) };
  }
  return { conversationId: randomUUID(), history: [] };
}

function trim(history: Turn[]): Turn[] {
  let h = history.slice(-MAX_MESSAGES);
  // Historia musi zaczynać się od wiadomości użytkownika (wymóg Messages API).
  while (h.length && h[0].role !== "user") h = h.slice(1);
  return h;
}

/** Dopisuje turę (pytanie + odpowiedź), przycina do MAX_TURNS i odświeża TTL 24 h. */
export async function saveTurn(
  principalId: string,
  conversationId: string,
  history: Turn[],
  question: string,
  answerText: string,
): Promise<void> {
  const next = trim([
    ...history,
    { role: "user", content: question },
    { role: "assistant", content: answerText },
  ]);
  await getRedis().set(conversationKey(principalId, conversationId), JSON.stringify(next), {
    ex: CONVERSATION_TTL_SECONDS,
  });
}
