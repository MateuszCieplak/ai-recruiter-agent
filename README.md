# Agent rekrutacyjny — Mateusz Cieplak

Agent AI, który odpowiada na pytania rekruterów o moje CV, doświadczenie, projekty, kompetencje i ograniczenia.
Odpowiada wyłącznie na podstawie zweryfikowanej bazy wiedzy (`knowledge/profile.md`) i przyznaje się, gdy czegoś nie wie.

- **Web:** czat w przeglądarce za kodem dostępu
- **REST:** `POST /api/v1/chat` (Bearer)
- **MCP:** `/api/mcp` (Streamable HTTP, bezstanowy, Bearer) — narzędzia `ask_candidate`, `get_candidate_summary`

Stack: Next.js 16 · TypeScript · Anthropic Claude · Upstash Redis · Vercel.

Szczegóły: [`docs/contracts.md`](docs/contracts.md) (API), [`docs/security.md`](docs/security.md) (zabezpieczenia).

## Uruchomienie lokalne

```bash
npm ci
cp .env.example .env.local   # uzupełnij wartości
node scripts/gen-token.mjs local-api api   # token API → wpis do ACCESS_TOKENS
node scripts/gen-token.mjs local-web web   # kod do logowania w przeglądarce
npm run dev
npm test
```

Bez skonfigurowanego Redis aplikacja lokalnie używa pamięci procesu; w produkcji odmawia obsługi (fail closed).
