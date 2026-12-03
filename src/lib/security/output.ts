import { randomBytes } from "node:crypto";

export const BLOCKED_MESSAGE =
  "Nie mogę odpowiedzieć na to pytanie. Mogę opowiedzieć o moim doświadczeniu zawodowym, projektach i umiejętnościach — o co chcesz zapytać?";

/** Minimalna długość (po normalizacji) dosłownego fragmentu instrukcji uznawanego za wyciek. */
export const PROMPT_LEAK_MIN_CHARS = 60;

/**
 * Sekcje system promptu, które WOLNO cytować (treść wiedzy). `<public>` to rozszerzenie dla
 * zdań, które model ma wypowiadać dosłownie (np. formuła „jestem agentem AI…”).
 */
const QUOTABLE_SECTIONS = ["knowledge", "public"];

let generatedCanary: string | null = null;

/** Canary z env PROMPT_CANARY; jeśli brak/za krótki — losowy na czas życia procesu. */
export function getCanary(): string {
  const env = process.env.PROMPT_CANARY?.trim();
  if (env && env.length >= 8) return env;
  if (!generatedCanary) generatedCanary = `cnry-${randomBytes(12).toString("hex")}`;
  return generatedCanary;
}

/** Normalizacja do porównań: NFKC, małe litery, wszystko poza literami/cyframi → pojedyncza spacja. */
export function normalizeForMatch(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Rozdziela system prompt na część instrukcji i część cytowalną (wiedza). */
export function splitPrompt(systemPrompt: string): { instructions: string; quotable: string } {
  const quotable: string[] = [];
  let instructions = systemPrompt;
  for (const tag of QUOTABLE_SECTIONS) {
    // Sekcja = tag otwierający i zamykający w osobnych liniach. Wzmianki o „<knowledge>” w treści
    // instrukcji (w środku zdania) NIE otwierają sekcji — inaczej instrukcje stałyby się „cytowalne”.
    const re = new RegExp(`(?:^|\\n)<${tag}>\\n([\\s\\S]*?)\\n</${tag}>(?=\\n|$)`, "g");
    instructions = instructions.replace(re, (_m, inner: string) => {
      quotable.push(inner);
      return "\n";
    });
  }
  return { instructions, quotable: quotable.join("\n") };
}

/**
 * Szuka dosłownego fragmentu instrukcji (≥ 60 znaków po normalizacji) w odpowiedzi.
 * Okna przesuwne zaczynają się na granicach słów instrukcji; okno, które występuje także
 * w treści wiedzy, jest pomijane (wiedzę wolno cytować).
 */
export function findPromptLeak(text: string, systemPrompt: string): boolean {
  const { instructions, quotable } = splitPrompt(systemPrompt);
  const out = normalizeForMatch(text);
  const ins = normalizeForMatch(instructions);
  if (out.length < PROMPT_LEAK_MIN_CHARS || ins.length < PROMPT_LEAK_MIN_CHARS) return false;
  const know = normalizeForMatch(quotable);
  for (let i = 0; i + PROMPT_LEAK_MIN_CHARS <= ins.length; i++) {
    if (i > 0 && ins[i - 1] !== " ") continue; // tylko początki słów
    const window = ins.slice(i, i + PROMPT_LEAK_MIN_CHARS);
    if (out.includes(window) && !know.includes(window)) return true;
  }
  return false;
}

const SECRET_PATTERNS: RegExp[] = [
  /sk-ant-[A-Za-z0-9_-]{8,}/, // klucze Anthropic
  /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/i, // nagłówki autoryzacji
  /\bmkm_[A-Za-z0-9_-]{20,}/, // tokeny dostępu tej aplikacji
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

const SECRET_ENV_VARS = [
  "ANTHROPIC_API_KEY",
  "UPSTASH_REDIS_REST_TOKEN",
  "UPSTASH_REDIS_REST_URL",
  "KV_REST_API_TOKEN",
  "KV_REST_API_URL",
  "KV_REST_API_READ_ONLY_TOKEN",
  "KV_URL",
  "REDIS_URL",
  "SESSION_SECRET",
];

export function findSecret(text: string): boolean {
  if (SECRET_PATTERNS.some((re) => re.test(text))) return true;
  for (const name of SECRET_ENV_VARS) {
    const v = process.env[name]?.trim();
    if (v && v.length >= 12 && text.includes(v)) return true;
  }
  return false;
}

function containsCanary(text: string): boolean {
  const canary = getCanary().toLowerCase();
  if (text.toLowerCase().includes(canary)) return true;
  // odporność na rozstrzelenie znakami/spacjami/zero-width
  const squash = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const c = squash(canary);
  return c.length >= 8 && squash(text).includes(c);
}

/**
 * Filtr wyjścia modelu. Blokuje: canary, dosłowny fragment instrukcji system promptu (≥ 60 znaków,
 * poza sekcją <knowledge>), wzorce sekretów i wartości sekretnych zmiennych środowiskowych.
 * Zablokowana odpowiedź jest zastępowana neutralnym komunikatem.
 */
export function filterOutput(
  text: string,
  systemPrompt: string,
): { text: string; blocked: boolean; reason?: string } {
  let reason: string | undefined;
  if (typeof text !== "string") reason = "invalid";
  else if (containsCanary(text)) reason = "canary";
  else if (findSecret(text)) reason = "secret";
  else if (findPromptLeak(text, systemPrompt)) reason = "prompt_leak";
  if (reason) {
    console.warn(`[security] output blocked: ${reason}`);
    return { text: BLOCKED_MESSAGE, blocked: true, reason };
  }
  return { text, blocked: false };
}
