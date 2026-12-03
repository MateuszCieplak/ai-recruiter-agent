/** GET /api/health — bez auth i bez danych. */
export async function GET(): Promise<Response> {
  return Response.json({ status: "ok" });
}
