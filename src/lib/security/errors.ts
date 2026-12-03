export type ErrorCode =
  | "invalid_input"
  | "unauthorized"
  | "forbidden"
  | "rate_limited"
  | "budget_exhausted"
  | "unavailable"
  | "internal_error";

const STATUS: Record<ErrorCode, number> = {
  invalid_input: 400,
  unauthorized: 401,
  forbidden: 403,
  rate_limited: 429,
  budget_exhausted: 503,
  unavailable: 503,
  internal_error: 500,
};

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  invalid_input: "Nieprawidłowe dane wejściowe.",
  unauthorized: "Brak lub nieprawidłowe dane uwierzytelniające.",
  forbidden: "Żądanie odrzucone.",
  rate_limited: "Zbyt wiele żądań. Spróbuj ponownie później.",
  budget_exhausted: "Dzienny limit wykorzystania został wyczerpany. Spróbuj jutro.",
  unavailable: "Usługa jest chwilowo niedostępna.",
  internal_error: "Wystąpił błąd wewnętrzny.",
};

/** Odpowiedź błędu w formacie kontraktu: { error: { code, message } }. */
export function errorResponse(
  code: ErrorCode,
  message: string = DEFAULT_MESSAGE[code],
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status: STATUS[code],
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

/** Bezpieczne logowanie wyjątku — tylko nazwa klasy, bez treści (może zawierać URL/tokeny). */
export function logError(context: string, err: unknown): void {
  const name = err instanceof Error ? err.name : typeof err;
  console.error(`[security] ${context}: ${name}`);
}
