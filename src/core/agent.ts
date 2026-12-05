import Anthropic from "@anthropic-ai/sdk";
import { filterOutput, getCanary } from "@/lib/security";
import { getKnowledge } from "./knowledge";
import { buildSystemPrompt } from "./prompt";
import { detectLanguage } from "./greeting";

export type Turn = { role: "user" | "assistant"; content: string };
export type AgentAnswer = {
  text: string;
  usage: { input_tokens: number; output_tokens: number };
  blocked: boolean;
};

export const DEFAULT_MODEL = "claude-haiku-5-5";
// Haiku 5.5 ma domyślnie włączone myślenie (adaptive) – jego tokeny liczą się do max_tokens,
// więc limit musi zostawić miejsce na myślenie i odpowiedź. Długość odpowiedzi steruje prompt.
const DEFAULT_MAX_OUTPUT_TOKENS = 4000;
const REQUEST_TIMEOUT_MS = 40_000;

const BLOCKED_TEXT =
  "Nie mogę udzielić tej odpowiedzi. Zadaj proszę inne pytanie dotyczące mojej kandydatury. / " +
  "I can't provide that answer. Please ask another question about my candidacy.";
const EMPTY_TEXT =
  "Nie potrafię odpowiedzieć na to pytanie. Najlepiej zapytaj o to bezpośrednio Mateusza. / " +
  "I can't answer that question. Please ask Mateusz directly.";

export function getModel(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;
}

function getMaxOutputTokens(): number {
  const n = Number.parseInt(process.env.MAX_OUTPUT_TOKENS ?? "", 10);
  return Number.isFinite(n) && n > 0 && n <= 8000 ? n : DEFAULT_MAX_OUTPUT_TOKENS;
}

/** Modele obsługujące wiadomości `role: "system"` w środku rozmowy (starsze zwracają 400). */
function supportsMidConversationSystem(model: string): boolean {
  return /haiku-5|sonnet-5-5|opus-5|opus-4-8|fable|mythos/.test(model);
}

/** Ucina tekst do ostatniej pełnej linii i dopisuje notkę o skróceniu odpowiedzi. */
export function truncateGracefully(raw: string, lang: "pl" | "en"): string {
  const cut = raw.lastIndexOf("\n");
  const body = (cut > 0 ? raw.slice(0, cut) : raw).trimEnd();
  const note =
    lang === "en"
      ? "(Answer shortened – ask about a specific item for details.)"
      : "(Odpowiedź skrócona – dopytaj o konkretny punkt, by poznać szczegóły.)";
  return `${body}

${note}`;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  // Klucz z ANTHROPIC_API_KEY (domyślne zachowanie SDK).
  client ??= new Anthropic({ timeout: REQUEST_TIMEOUT_MS, maxRetries: 1 });
  return client;
}

let cachedPrompt: { canary: string; knowledge: string; prompt: string } | null = null;
/** System prompt (wiedza + canary) – budowany raz i zapamiętywany, dopóki wejście się nie zmieni. */
export function getSystemPrompt(): string {
  const knowledge = getKnowledge();
  const canary = getCanary();
  if (!cachedPrompt || cachedPrompt.canary !== canary || cachedPrompt.knowledge !== knowledge) {
    cachedPrompt = { canary, knowledge, prompt: buildSystemPrompt(knowledge, canary) };
  }
  return cachedPrompt.prompt;
}

export async function answer(question: string, history: Turn[]): Promise<AgentAnswer> {
  const systemPrompt = getSystemPrompt();

  const messages: Anthropic.MessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: question },
  ];
  // W dalszych turach model potrafi trzymać się języka wcześniejszej rozmowy – przypominamy
  // język bieżącego pytania wiadomością systemową w środku rozmowy (nie psuje cache promptu).
  if (history.length > 0 && supportsMidConversationSystem(getModel())) {
    const lang = detectLanguage(question) === "en" ? "po angielsku" : "po polsku";
    messages.push({ role: "system", content: `Odpowiedz ${lang}, w 1. osobie.` } as unknown as Anthropic.MessageParam);
  }

  // Bez streamingu i bez narzędzi. Sampling (temperature) pomijamy: SDK 1.16 wysyła
  // anthropic-version 2026-10-21, w której temperature/top_p/top_k zwracają 400.
  const response = await getClient().messages.create({
    model: getModel(),
    max_tokens: getMaxOutputTokens(),
    system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
    messages,
  });

  const usage = {
    input_tokens:
      (response.usage.input_tokens ?? 0) +
      (response.usage.cache_creation_input_tokens ?? 0) +
      (response.usage.cache_read_input_tokens ?? 0),
    output_tokens: response.usage.output_tokens ?? 0,
  };

  const raw = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();

  if (response.stop_reason === "refusal" || !raw) {
    return { text: EMPTY_TEXT, usage, blocked: false };
  }

  // Odpowiedź ucięta limitem tokenów: odcinamy niedokończoną ostatnią linię i dopisujemy informację,
  // zamiast urywać w pół słowa (np. w środku adresu e-mail lub linku).
  const text =
    response.stop_reason === "max_tokens" ? truncateGracefully(raw, detectLanguage(question)) : raw;

  if (!text) {
    return { text: EMPTY_TEXT, usage, blocked: false };
  }

  const filtered = filterOutput(text, systemPrompt);
  if (filtered.blocked) {
    // filterOutput loguje powód i podstawia neutralny komunikat.
    return { text: filtered.text || BLOCKED_TEXT, usage, blocked: true };
  }
  return { text: filtered.text, usage, blocked: false };
}
