import { handleLogin, handleLogout } from "@/lib/security/session";

// Logowanie kodem dostępu (token kind "web") → podpisane ciasteczko sesji; DELETE → wylogowanie.
export async function POST(req: Request): Promise<Response> {
  return handleLogin(req);
}

export async function DELETE(req: Request): Promise<Response> {
  return handleLogout(req);
}
