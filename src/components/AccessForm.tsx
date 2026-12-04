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
      <label htmlFor="access-code" className="text-sm font-medium text-ink">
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
        placeholder="mkm_…"
        className="field w-full rounded-xl px-3.5 py-3 font-mono text-base"
      />
      <p id="access-code-hint" className="text-sm text-muted">
        Kod otrzymałeś/aś razem z linkiem do aplikacji.
      </p>
      {error ? (
        <p
          id="access-code-error"
          role="alert"
          className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="btn btn-primary mt-1 w-full text-base"
      >
        {pending ? "Sprawdzam…" : "Wejdź do czatu →"}
      </button>
    </form>
  );
}
