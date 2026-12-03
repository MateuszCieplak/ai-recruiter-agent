import { handleMcp } from "@/core/mcp-server";

// Runtime: Node.js (domyślny). Przy cacheComponents eksport `runtime` jest niedozwolony.
export const maxDuration = 60;

/** /api/mcp — MCP Streamable HTTP, bezstanowy, Authorization: Bearer <token>. */
export async function POST(req: Request): Promise<Response> {
  return handleMcp(req);
}

export async function GET(req: Request): Promise<Response> {
  return handleMcp(req);
}

export async function DELETE(req: Request): Promise<Response> {
  return handleMcp(req);
}
