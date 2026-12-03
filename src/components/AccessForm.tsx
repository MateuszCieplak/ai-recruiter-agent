"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatWait, retryAfterSeconds } from "./api-errors";

export function AccessForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError("Wpisz kod dostępu.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmed }),
        credentials: "same-origin",
      });
      if (res.ok) {
        setCode("");
        router.replace("/chat");
        return;
      }
      if (res.status === 401) {
        setError("Nieprawidłowy lub wygasły kod.");
      } else if (res.status === 429) {
        const wait = retryAfterSeconds(res);
        // Limit prób logowania jest liczony w minutach — pokazujemy minuty.
        const minutes = wait === undefined ? undefined : Math.max(60, wait);
        setError(`Za dużo prób, spróbuj ${formatWait(minutes)}.`);
      } else if (res.status === 503) {
        setError("Usługa jest chwilowo niedostępna. Spróbuj ponownie za kilka minut.");
      } else {
        setError("Nie udało się zalogować. Spróbuj ponownie.");
      }
    } catch {
      setError("Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
      <label htmlFor="access-code" className="text-sm font-medium">
        Kod dostępu
      </label>
      <input
        id="access-code"
        name="code"
        type="password"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        required
        value={code}
        onChange={(e) => setCode(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "access-code-error" : "access-code-hint"}
        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-indigo-400"
      />
      <p id="access-code-hint" className="text-sm text-zinc-600 dark:text-zinc-400">
        Kod otrzymałeś/aś razem z linkiem do aplikacji.
      </p>
      {error ? (
        <p
          id="access-code-error"
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-1 inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-base font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:text-zinc-950 dark:hover:bg-indigo-400"
      >
        {pending ? "Sprawdzam…" : "Wejdź do czatu"}
      </button>
    </form>
  );
}
