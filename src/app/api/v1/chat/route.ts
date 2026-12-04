import { handleChat } from "@/core/chat-handler";

// Runtime: Node.js (domyślny). Przy cacheComponents eksport `runtime` jest niedozwolony.
export const maxDuration = 60;

/**
 * GET (np. otwarcie adresu w przeglądarce) — czytelna podpowiedź zamiast pustego 405.
 * Nie wymaga tokenu i nie zdradza niczego poza tym, co jest na publicznej stronie /docs.
 */
export function GET(): Response {
  return Response.json(
    {
      error: {
        code: "method_not_allowed",
        message:
          "Ten endpoint przyjmuje tylko POST z nagłówkiem Authorization: Bearer <token> i JSON {\"message\": \"...\"}. Instrukcja: /docs",
      },
    },
    { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } },
  );
}

/** POST /api/v1/chat — REST API dla integracji (Authorization: Bearer <token>). */
export async function POST(req: Request): Promise<Response> {
  return handleChat(req, "bearer");
}
