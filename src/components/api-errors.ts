// Wspólne helpery do obsługi błędów API (format z docs/contracts.md):
// { "error": { "code": "unauthorized", "message": "…" } }

export type ApiErrorBody = { error?: { code?: string; message?: string } };

export async function readErrorCode(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as ApiErrorBody;
    return typeof body?.error?.code === "string" ? body.error.code : undefined;
  } catch {
    return undefined;
  }
}

/** Liczba sekund z nagłówka Retry-After (sekundy albo data HTTP). */
export function retryAfterSeconds(res: Response): number | undefined {
  const raw = res.headers.get("Retry-After");
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(raw);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

/** „za 3 min” / „za 40 s” / „za chwilę”. */
export function formatWait(seconds: number | undefined): string {
  if (seconds === undefined || seconds <= 0) return "za chwilę";
  if (seconds < 60) return `za ${seconds} s`;
  return `za ${Math.ceil(seconds / 60)} min`;
}
