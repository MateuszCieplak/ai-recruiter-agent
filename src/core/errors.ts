export type ApiErrorCode =
  | "invalid_input"
  | "unauthorized"
  | "forbidden"
  | "rate_limited"
  | "budget_exhausted"
  | "unavailable"
  | "internal_error";

/** Odpowiedź błędu w formacie kontraktu: { error: { code, message } }. */
export function apiError(status: number, code: ApiErrorCode, message: string): Response {
  return Response.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
