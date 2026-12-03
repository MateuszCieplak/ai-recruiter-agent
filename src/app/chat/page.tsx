import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ChatClient } from "@/components/chat/ChatClient";

export const metadata: Metadata = {
  title: "Czat",
};

// Bramka sesji: sama obecność ciasteczka wystarcza do pokazania UI.
// Faktyczną weryfikację podpisu robi API (/api/chat) — 401 odsyła na „/”.
// cookies() jest w <Suspense>, więc statyczna część strony może być prerenderowana
// (wymóg cacheComponents).
async function SessionGate() {
  const cookieStore = await cookies();
  if (!cookieStore.has("session")) {
    redirect("/");
  }
  return <ChatClient />;
}

function ChatSkeleton() {
  return (
    <div
      className="flex min-h-64 flex-1 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400"
      aria-busy="true"
    >
      Ładowanie czatu…
    </div>
  );
}

export default function ChatPage() {
  return (
    <main className="mx-auto flex h-dvh w-full max-w-3xl flex-col px-4 pt-4 pb-3 sm:px-6 sm:pt-6">
      <header className="flex flex-col gap-1 pb-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Mateusz Cieplak — agent rekrutacyjny
          </h1>
          <Link
            href="/docs"
            className="text-sm font-medium text-indigo-700 underline underline-offset-4 hover:text-indigo-900 dark:text-indigo-300 dark:hover:text-indigo-200"
          >
            REST i MCP
          </Link>
        </div>
        <p
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
        >
          Rozmawiasz z agentem AI. Odpowiedzi opierają się wyłącznie na CV Mateusza.
        </p>
      </header>
      <Suspense fallback={<ChatSkeleton />}>
        <SessionGate />
      </Suspense>
    </main>
  );
}
