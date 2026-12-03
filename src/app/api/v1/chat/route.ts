import { handleChat } from "@/core/chat-handler";

// Runtime: Node.js (domyślny). Przy cacheComponents eksport `runtime` jest niedozwolony.
export const maxDuration = 60;

/** POST /api/v1/chat — REST API dla integracji (Authorization: Bearer <token>). */
export async function POST(req: Request): Promise<Response> {
  return handleChat(req, "bearer");
}
