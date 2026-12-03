import { handleChat } from "@/core/chat-handler";

// Runtime: Node.js (domyślny). Przy cacheComponents eksport `runtime` jest niedozwolony.
export const maxDuration = 60;

/** POST /api/chat — czat webowy (ciasteczko sesji; CSRF: Origin + Content-Type sprawdza guardRequest). */
export async function POST(req: Request): Promise<Response> {
  return handleChat(req, "session");
}
