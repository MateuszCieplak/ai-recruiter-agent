import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CodeBlock } from "@/components/CodeBlock";
import { APP_URL, TOKEN_ENV } from "./config";

export const metadata: Metadata = {
  title: "Integracja: REST i MCP",
  description: "Jak odpytywać agenta rekrutacyjnego Mateusza Cieplaka przez REST API i MCP.",
};

const curlExample = `export ${TOKEN_ENV}="<twój-token>"

curl -sS -X POST "${APP_URL}/api/v1/chat" \\
  -H "Authorization: Bearer $${TOKEN_ENV}" \\
  -H "Content-Type: application/json" \\
  -d '{"message": "Jakie masz doświadczenie z MCP?"}'`;

const followUpExample = `curl -sS -X POST "${APP_URL}/api/v1/chat" \\
  -H "Authorization: Bearer $${TOKEN_ENV}" \\
  -H "Content-Type: application/json" \\
  -d '{"message": "A jak to wyglądało w praktyce?", "conversation_id": "<conversation_id z poprzedniej odpowiedzi>"}'`;

const responseExample = `{
  "answer": "…",
  "conversation_id": "3f2b0c9e-…",
  "model": "claude-…",
  "usage": { "input_tokens": 1234, "output_tokens": 210 }
}`;

const errorExample = `{
  "error": { "code": "rate_limited", "message": "…" }
}`;

const mcpConfigExample = `{
  "mcpServers": {
    "mateusz-cieplak": {
      "type": "http",
      "url": "${APP_URL}/api/mcp",
      "headers": {
        "Authorization": "Bearer <twój-token>"
      }
    }
  }
}`;

const claudeCodeExample = `claude mcp add --transport http mateusz-cieplak "${APP_URL}/api/mcp" \\
  --header "Authorization: Bearer $${TOKEN_ENV}"`;

const ERRORS: Array<[string, string, string]> = [
  ["400", "invalid_input", "Niepoprawne pytanie (puste, za długie, znaki sterujące) lub zły JSON."],
  ["401", "unauthorized", "Brak, błędny lub wygasły token."],
  ["403", "forbidden", "Odrzucone żądanie (np. niedozwolony Origin)."],
  ["429", "rate_limited", "Przekroczony limit — patrz nagłówek Retry-After (sekundy)."],
  ["503", "budget_exhausted", "Wyczerpany dzienny budżet kosztów — spróbuj następnego dnia."],
  ["503", "unavailable", "Usługa chwilowo niedostępna."],
  ["500", "internal_error", "Błąd wewnętrzny (bez szczegółów)."],
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-zinc-800">
      {children}
    </code>
  );
}

export default function DocsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-3">
        <Link
          href="/"
          className="w-fit text-sm font-medium text-indigo-700 underline underline-offset-4 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
        >
          ← Strona główna
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">Integracja programowa: REST i MCP</h1>
        <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
          Agenta AI Mateusza Cieplaka możesz odpytywać bez przeglądarki: przez REST API albo jako
          serwer MCP podłączony do własnego klienta (np. Claude Desktop, Claude Code, Cursor). Agent
          odpowiada wyłącznie na podstawie CV Mateusza i przyznaje się, gdy czegoś nie wie.
        </p>
        <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
          Obie metody wymagają tokenu API przekazywanego w nagłówku{" "}
          <Code>Authorization: Bearer &lt;token&gt;</Code>. Token dostajesz od Mateusza — w
          przykładach jest zmienna <Code>${TOKEN_ENV}</Code>. Nie umieszczaj tokenu w repozytorium.
        </p>
      </header>

      <Section id="rest" title="REST: POST /api/v1/chat">
        <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
          Wyślij pytanie jako JSON. Pole <Code>conversation_id</Code> jest opcjonalne — pomiń je przy
          pierwszym pytaniu, a w kolejnych przekazuj wartość z poprzedniej odpowiedzi, by agent
          pamiętał kontekst (do 10 tur, przez 24 h). Odpowiedzi nie są streamowane.
        </p>
        <CodeBlock label="Pierwsze pytanie (bash)" code={curlExample} />
        <CodeBlock label="Kontynuacja rozmowy" code={followUpExample} />
        <CodeBlock label="Odpowiedź 200" code={responseExample} />
      </Section>

      <Section id="errors" title="Błędy">
        <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
          Wszystkie endpointy zwracają błędy w jednym formacie:
        </p>
        <CodeBlock label="Format błędu" code={errorExample} />
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Kody błędów">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-300 dark:border-zinc-700">
                <th scope="col" className="py-2 pr-4 font-semibold">HTTP</th>
                <th scope="col" className="py-2 pr-4 font-semibold">code</th>
                <th scope="col" className="py-2 font-semibold">Znaczenie</th>
              </tr>
            </thead>
            <tbody>
              {ERRORS.map(([status, code, meaning]) => (
                <tr key={code} className="border-b border-zinc-200 align-top dark:border-zinc-800">
                  <td className="py-2 pr-4 font-mono">{status}</td>
                  <td className="py-2 pr-4 font-mono">{code}</td>
                  <td className="py-2 text-zinc-700 dark:text-zinc-300">{meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="limits" title="Limity">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed text-zinc-700 dark:text-zinc-300">
          <li>
            <strong>10 pytań na minutę</strong> na token i <strong>20 żądań na minutę</strong> na
            adres IP — po przekroczeniu <Code>429</Code> z nagłówkiem <Code>Retry-After</Code> (w
            sekundach).
          </li>
          <li>
            <strong>Dzienny limit pytań</strong> przypisany do tokenu — po wyczerpaniu{" "}
            <Code>429</Code> do następnego dnia (UTC).
          </li>
          <li>
            Globalny <strong>dzienny budżet kosztów</strong> — po wyczerpaniu{" "}
            <Code>503 budget_exhausted</Code> do następnego dnia (UTC).
          </li>
          <li>
            W MCP limity pytań i budżet zużywa tylko <Code>tools/call ask_candidate</Code>;{" "}
            <Code>initialize</Code>, <Code>tools/list</Code> i <Code>get_candidate_summary</Code>{" "}
            liczą się wyłącznie do limitu na IP.
          </li>
          <li>
            Pytanie: <strong>od 1 do 1000 znaków</strong>, bez znaków sterujących.
          </li>
          <li>Tokeny mają datę ważności — po niej API zwraca <Code>401</Code>.</li>
        </ul>
      </Section>

      <Section id="mcp" title="MCP: /api/mcp">
        <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
          Endpoint <Code>{`${APP_URL}/api/mcp`}</Code> działa w transporcie{" "}
          <strong>Streamable HTTP</strong> (bezstanowo). Uwierzytelnianie: nagłówek{" "}
          <Code>Authorization: Bearer &lt;token&gt;</Code>. Udostępnione narzędzia:
        </p>
        <dl className="flex flex-col gap-3">
          <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <dt className="font-mono text-sm font-semibold">
              ask_candidate({"{"} question: string, conversation_id?: string {"}"})
            </dt>
            <dd className="mt-1 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              Zadaje pytanie agentowi. Zwraca tekst odpowiedzi, a{" "}
              <Code>conversation_id</Code> w <Code>structuredContent</Code> — przekaż go w kolejnym
              wywołaniu, by kontynuować rozmowę.
            </dd>
          </div>
          <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <dt className="font-mono text-sm font-semibold">get_candidate_summary()</dt>
            <dd className="mt-1 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              Zwraca krótki, statyczny profil kandydata (bez wywołania modelu, nie zużywa budżetu).
            </dd>
          </div>
        </dl>
        <CodeBlock label="Przykładowa konfiguracja klienta MCP (JSON)" code={mcpConfigExample} />
        <CodeBlock label="Claude Code (CLI)" code={claudeCodeExample} />
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Dokładny format pliku konfiguracyjnego zależy od klienta — kluczowe są adres{" "}
          <Code>url</Code> i nagłówek <Code>Authorization</Code>.
        </p>
      </Section>
    </main>
  );
}
