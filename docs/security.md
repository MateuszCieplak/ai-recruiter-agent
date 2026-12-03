# Bezpieczeństwo i koszty

Założenie: wdrożenie będzie atakowane (skanery, ręczne próby prompt injection, zalewanie żądaniami).
Zasada nadrzędna: **fail closed** — brak konfiguracji lub awaria zależności oznacza odmowę (401/503), nigdy otwarty dostęp.
Nie istnieją żadne endpointy administracyjne (wskazówka z materiałów zadania, że „funkcje administracyjne mogą być bez autoryzacji”, jest celowo ignorowana).

Kod: `src/lib/security/*`, `src/lib/redis.ts`, `src/app/api/session/route.ts`, `scripts/gen-token.mjs`.

## Warstwy (kolejność w `guardRequest`)

1. **CSRF (tylko sesja web)** — wymagany `Origin` równy hostowi aplikacji, odrzucenie `Sec-Fetch-Site: cross-site`, wymagany `Content-Type: application/json`; ciasteczko `SameSite=Strict`.
2. **Uwierzytelnienie**
   - API/MCP: `Authorization: Bearer <token>`. W env są **tylko hashe SHA-256** tokenów (`ACCESS_TOKENS`, walidowane Zod); porównanie `crypto.timingSafeEqual` z każdym wpisem bez wczesnego wyjścia; sprawdzane `kind` i `expires`.
   - Web: kod dostępu (token `kind: "web"`) wymieniany w `POST /api/session` na ciasteczko `session` = `base64url({label, exp})` + HMAC-SHA256 (`SESSION_SECRET` ≥ 32 znaki), 12 h, `HttpOnly`, `SameSite=Strict`, `Secure` w produkcji. Przy każdym żądaniu sprawdzamy, że token o tej etykiecie nadal istnieje i nie wygasł — usunięcie wpisu z `ACCESS_TOKENS` unieważnia sesje.
   - Logowanie: 5 prób / 15 min / IP, liczona każda próba.
   - Tokeny: 32 losowe bajty (256 bitów) z prefiksem `mkm_` — zgadywanie jest niewykonalne, a prefiks pozwala wykrywać je w wyjściu modelu.
3. **Limity zapytań** — per IP 20/min, per principal 10/min oraz dobowy limit z tokenu (`daily`, domyślnie 200). 429 + `Retry-After`.
   Uwierzytelnienie jest przed limitami, więc żądania bez ważnego tokenu nie generują zapytań do Redis (nie da się nimi wyczerpać kwoty Upstash).
4. **Budżet kosztów** — `recordUsage` po każdym wywołaniu LLM liczy koszt z `PRICE_*_PER_MTOK` i dodaje go (`INCRBYFLOAT`) do `budget:{dzień UTC}` i `usage:{principal}:{dzień}` (TTL 48 h). Gdy wydatek ≥ `DAILY_BUDGET_USD` — 503 `budget_exhausted`. Drugim, twardym bezpiecznikiem jest limit wydatków ustawiony na kluczu w konsoli Anthropic.

Błędy zawsze w formacie `{ "error": { "code", "message" } }`, bez szczegółów wewnętrznych; logi zawierają tylko nazwę błędu — nigdy tokenów, ciasteczek ani treści env.

## Mapowanie na OWASP Top 10 for LLM Applications (2025)

| Ryzyko | Zabezpieczenia |
|---|---|
| **LLM01 Prompt Injection** | Normalizacja wejścia (`validateQuestion`: NFKC, usunięcie znaków sterujących, zero-width i nadpisań kierunku tekstu, limit 1000 znaków) utrudnia ukryte instrukcje. Wiedza w wydzielonej sekcji `<knowledge>`, instrukcje traktują treść użytkownika i dokumentów jako dane. Model nie ma narzędzi, więc udana iniekcja może co najwyżej zmienić treść odpowiedzi — a tę sprawdza filtr wyjścia (bez streamingu, więc filtr widzi całość przed wysłaniem). |
| **LLM02 Sensitive Information Disclosure** (+ LLM07 System Prompt Leakage) | `filterOutput` blokuje: canary (`PROMPT_CANARY`, wykrywany także po rozstrzeleniu znakami), dosłowne fragmenty instrukcji system promptu ≥ 60 znaków (okna przesuwne po znormalizowanym tekście; treść `<knowledge>` wolno cytować), wzorce sekretów (`sk-ant-…`, `Bearer …`, `mkm_…`, klucze prywatne) i wartości sekretnych zmiennych env. Sekrety nigdy nie trafiają do promptu ani repozytorium; w env tylko hashe tokenów. |
| **LLM06 Excessive Agency** | Brak narzędzi po stronie modelu, brak zapisu, brak endpointów administracyjnych. Agent może wyłącznie odpowiadać tekstem na podstawie statycznej wiedzy. Historia rozmów izolowana per principal. |
| **LLM10 Unbounded Consumption** | Limity per IP / per principal / dobowe, globalny dzienny budżet USD, `MAX_OUTPUT_TOKENS`, limit długości pytania i historii (10 tur), limit rozmiaru body logowania, limit wydatków w konsoli Anthropic. Brak Redis w produkcji ⇒ 503 (bez Redis nie da się egzekwować limitów). |

## Decyzje projektowe

- **Własny licznik okna stałego zamiast `@upstash/ratelimit`.** Biblioteka wymaga skryptów Lua (`EVAL`), których nie ma w interfejsie `RedisLike` ani w fallbacku w pamięci — testy lokalne musiałyby mockować Upstash. `INCRBY` + `EXPIRE` na kluczu zawierającym numer okna daje te same gwarancje dla naszej skali, działa identycznie na Upstash i w pamięci i jest w pełni testowalny. Wada okna stałego (do 2× limitu na granicy okien) jest akceptowalna przy limitach rzędu 10–20/min.
- **Budżet sprawdzany przed wywołaniem, doliczany po nim.** Równoległe żądania mogą przekroczyć budżet o koszt kilku odpowiedzi (≈ ułamki centa każda) — akceptowalne; twardy limit zapewnia konsola Anthropic.
- **Filtr dosłownych fragmentów** porównuje tekst po normalizacji (małe litery, bez interpunkcji i formatowania Markdown), więc przeformatowanie nie omija go. Parafraza/tłumaczenie promptu nie jest wykrywane dosłownie — od tego są canary i instrukcje w prompcie; system prompt i tak nie zawiera sekretów.
- **IP klienta** z pierwszego wpisu `x-forwarded-for` / `x-real-ip` — na Vercel ustawiane przez platformę.

## Zarządzanie tokenami

```bash
node scripts/gen-token.mjs mkm-api api 200 2026-12-31T23:59:59Z
node scripts/gen-token.mjs mkm-web web
```
Skrypt wypisuje token (przekazywany odbiorcy raz) i wpis JSON do `ACCESS_TOKENS` (sam hash). Odwołanie dostępu = usunięcie wpisu i redeploy.
