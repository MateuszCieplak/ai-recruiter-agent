import { errorResponse } from "./errors";

export const MAX_QUESTION_CHARS = 1000;
/** Twardy limit przed normalizacją — nie normalizujemy megabajtów tekstu. */
const MAX_RAW_CHARS = 8000;

/**
 * Walidacja i normalizacja pytania:
 * NFKC → \r\n i \r na \n, tab na spację → usunięcie znaków sterujących (Cc poza \n),
 * znaków formatujących (Cf: zero-width, nadpisania kierunku tekstu; poza ZWJ używanym w emoji)
 * i niesparowanych surogatów → trim → długość 1..1000 (w punktach kodowych).
 */
export function validateQuestion(
  input: unknown,
): { ok: true; value: string } | { ok: false; response: Response } {
  if (typeof input !== "string") {
    return { ok: false, response: errorResponse("invalid_input", "Pole „message” musi być tekstem.") };
  }
  if (input.length > MAX_RAW_CHARS) {
    return {
      ok: false,
      response: errorResponse("invalid_input", `Pytanie może mieć maksymalnie ${MAX_QUESTION_CHARS} znaków.`),
    };
  }
  const value = input
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[^\P{Cc}\n]/gu, "")
    .replace(/[^\P{Cf}‍]/gu, "")
    .replace(/\p{Cs}/gu, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const length = Array.from(value).length;
  if (length < 1) {
    return { ok: false, response: errorResponse("invalid_input", "Pytanie nie może być puste.") };
  }
  if (length > MAX_QUESTION_CHARS) {
    return {
      ok: false,
      response: errorResponse("invalid_input", `Pytanie może mieć maksymalnie ${MAX_QUESTION_CHARS} znaków.`),
    };
  }
  return { ok: true, value };
}
