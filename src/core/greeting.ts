import { GREETING_EN, GREETING_PL } from "./prompt";

const PL_CHARS = /[ąćęłńóśźż]/i;
const PL_WORDS =
  /\b(jak|jakie|jaki|jaka|czy|co|gdzie|ile|kiedy|dlaczego|opowiedz|masz|jest|jesteś|się|nie|twoje|twoim|twój|pracowałeś|znasz|mi|o|w|z|na|że)\b/i;
const EN_WORDS =
  /\b(the|you|your|what|how|do|does|did|are|is|have|has|tell|me|about|which|why|when|can|with|experience)\b/i;

/** Prosta heurystyka języka pytania: polskie znaki lub słowa ⇒ PL, angielskie słowa ⇒ EN, domyślnie PL. */
export function detectLanguage(text: string): "pl" | "en" {
  if (PL_CHARS.test(text)) return "pl";
  const pl = (text.match(new RegExp(PL_WORDS, "gi")) ?? []).length;
  const en = (text.match(new RegExp(EN_WORDS, "gi")) ?? []).length;
  return en > pl ? "en" : "pl";
}

/** Usuwa powitanie dopisane przez model mimo instrukcji (pierwszy akapit z formułą „agent AI Mateusza”). */
function stripModelGreeting(text: string): string {
  // Pierwsze zdanie zaczynające się od powitania i zawierające formułę „agent AI Mateusza”.
  const re = /^\s*(cześć|hej|dzień dobry|hi|hello)[^\n]*?(agent(em)? ai mateusza|mateusz'?s ai agent)[^.!\n]*[.!]?\s*/i;
  return text.replace(re, "");
}

/** Zastępuje wewnętrzne nazwy sekcji promptu, gdyby model je wymienił. */
function hideInternalTags(text: string): string {
  return text.replace(/<\/?\s*(knowledge|public)\s*>/gi, "CV");
}

/**
 * Końcowa obróbka odpowiedzi: ukrycie wewnętrznych znaczników, a na początku rozmowy –
 * deterministyczne powitanie w języku pytania (zamiast polegać na modelu).
 */
export function finalizeAnswer(text: string, question: string, isFirstTurn: boolean): string {
  let out = hideInternalTags(stripModelGreeting(text)).trim();
  if (isFirstTurn) {
    const greeting = detectLanguage(question) === "en" ? GREETING_EN : GREETING_PL;
    out = `${greeting}\n\n${out}`;
  }
  return out;
}
