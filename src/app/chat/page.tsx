import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ChatClient } from "@/components/chat/ChatClient";
import { SiteHeader } from "@/components/SiteHeader";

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
      className="panel flex min-h-64 flex-1 items-center justify-center text-sm text-muted"
      aria-busy="true"
    >
      Ładowanie czatu…
    </div>
  );
}

export default function ChatPage() {
  return (
    <div className="flex h-dvh flex-col">
      <SiteHeader current="chat" />
      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-4 pt-5 pb-3 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 pb-4">
          <div>
            <p className="font-mono text-xs tracking-widest text-accent uppercase">Czat z agentem</p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">
              Zapytaj o <em className="text-gradient pr-1 font-serif font-normal">moje doświadczenie</em>
            </h1>
          </div>
          <p className="flex items-center gap-2 rounded-full border border-line bg-surface/60 px-3 py-1 text-xs text-ink-soft">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
            Rozmawiasz z agentem AI – odpowiada tylko na podstawie CV
          </p>
        </header>
        <Suspense fallback={<ChatSkeleton />}>
          <SessionGate />
        </Suspense>
      </main>
    </div>
  );
}
