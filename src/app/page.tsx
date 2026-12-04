import Link from "next/link";
import { AccessForm } from "@/components/AccessForm";
import { SiteHeader } from "@/components/SiteHeader";

const FACTS = [
  { value: "2+ lata", label: "komercyjnie w IT" },
  { value: "Next.js", label: "React · TypeScript" },
  { value: "MCP", label: "2 serwery, 29 narzędzi" },
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="relative isolate flex flex-1 overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <div className="hero-grid absolute inset-0" />
          <div className="aurora -top-40 -right-32 size-[34rem]" />
          <div className="aurora aurora-delay top-1/3 -left-48 size-[28rem]" />
        </div>

        <div className="mx-auto grid w-full max-w-5xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-16">
          <header>
            <p className="font-mono text-xs tracking-widest text-accent uppercase">Agent rekrutacyjny</p>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              Porozmawiaj z moim{" "}
              <em className="text-gradient pr-1 font-serif font-normal">agentem AI</em>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-pretty text-ink-soft">
              Odpowiada na pytania o moje doświadczenie, projekty, umiejętności i warunki współpracy – w pierwszej
              osobie, wyłącznie na podstawie mojego CV. Gdy czegoś nie wie, mówi to wprost.
            </p>
            <ul className="mt-6 flex flex-col gap-2 text-sm text-ink-soft">
              {[
                "Odpowiedzi tylko ze zweryfikowanego profilu – bez zgadywania.",
                "Zawsze przedstawia się jako agent AI, nie jako ja.",
                "Dostępny też przez REST API i serwer MCP.",
              ].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
                  {item}
                </li>
              ))}
            </ul>
            <dl className="mt-10 grid max-w-xl grid-cols-3 gap-4 border-t border-line pt-6">
              {FACTS.map((fact) => (
                <div key={fact.label} className="flex flex-col-reverse justify-end gap-1">
                  <dt className="text-xs text-pretty text-muted sm:text-sm">{fact.label}</dt>
                  <dd className="text-xl font-semibold tracking-tight whitespace-nowrap sm:text-2xl">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </header>

          <section aria-labelledby="login-heading" className="panel p-6 sm:p-7">
            <p className="flex items-center gap-2 text-sm text-muted">
              <span aria-hidden="true" className="relative flex size-2">
                <span className="ping absolute inline-flex size-full rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              Dostęp chroniony kodem
            </p>
            <h2 id="login-heading" className="mt-3 text-xl font-semibold tracking-tight">
              Wejście do czatu
            </h2>
            <div className="mt-5">
              <AccessForm />
            </div>
            <p className="mt-6 border-t border-line pt-5 text-sm text-ink-soft">
              Wolisz podłączyć agenta do własnych narzędzi?{" "}
              <Link href="/docs" className="link">
                Integracja: REST i MCP →
              </Link>
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
