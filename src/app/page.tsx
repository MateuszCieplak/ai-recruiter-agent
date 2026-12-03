import Link from "next/link";
import { AccessForm } from "@/components/AccessForm";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-4 py-12 sm:px-6">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
          Agent rekrutacyjny
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Porozmawiaj z agentem AI Mateusza Cieplaka
        </h1>
        <p className="text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
          To agent AI, który odpowiada na pytania o doświadczenie zawodowe Mateusza
          (Frontend Developer, Next.js) — w pierwszej osobie, w jego imieniu.
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <li>Odpowiada wyłącznie na podstawie CV Mateusza.</li>
          <li>Gdy czegoś nie wie, mówi to wprost — zamiast zgadywać.</li>
          <li>Zawsze jest agentem AI, a nie Mateuszem we własnej osobie.</li>
        </ul>
      </header>

      <section
        aria-labelledby="login-heading"
        className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900/60"
      >
        <h2 id="login-heading" className="mb-4 text-lg font-semibold">
          Wejście do czatu
        </h2>
        <AccessForm />
      </section>

      <p className="text-sm text-zinc-700 dark:text-zinc-300">
        Wolisz podłączyć agenta do własnych narzędzi?{" "}
        <Link
          href="/docs"
          className="font-medium text-indigo-700 underline underline-offset-4 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
        >
          Integracja programowa: REST i MCP
        </Link>
      </p>
    </main>
  );
}
