"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { formatWait, readErrorCode, retryAfterSeconds } from "../api-errors";
import { MessageText } from "./MessageText";

const MAX_CHARS = 1000;

const SUGGESTIONS = [
  "Opowiedz o swoim doświadczeniu z MCP",
  "Jakie projekty prowadziłeś jako główny programista?",
  "Czego nie umiesz / jakie masz ograniczenia?",
  "Dlaczego pasujesz na Forward Deployed Engineera?",
];

type Message = { id: number; role: "user" | "assistant"; text: string };

let messageSeq = 0;

type ChatResult =
  | { ok: true; answer: string; conversationId: string }
  | { ok: false; error: string; unauthorized?: boolean };

async function postChat(message: string, conversationId: string | null): Promise<ChatResult> {
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(
        conversationId ? { message, conversation_id: conversationId } : { message },
      ),
    });
  } catch {
    return {
      ok: false,
      error: "Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.",
    };
  }

  if (res.ok) {
    try {
      const data = (await res.json()) as { answer?: unknown; conversation_id?: unknown };
      if (typeof data.answer === "string" && typeof data.conversation_id === "string") {
        return { ok: true, answer: data.answer, conversationId: data.conversation_id };
      }
    } catch {
      // przechodzimy do komunikatu ogólnego
    }
    return { ok: false, error: "Otrzymano nieoczekiwaną odpowiedź serwera. Spróbuj ponownie." };
  }

  const code = await readErrorCode(res);
  switch (res.status) {
    case 400:
      return {
        ok: false,
        error: `Nie mogę wysłać tej wiadomości. Pytanie musi mieć od 1 do ${MAX_CHARS} znaków i nie może zawierać znaków sterujących.`,
      };
    case 401:
      return { ok: false, error: "Sesja wygasła. Zaloguj się ponownie.", unauthorized: true };
    case 403:
      return { ok: false, error: "Żądanie zostało odrzucone. Odśwież stronę i spróbuj ponownie." };
    case 429:
      return {
        ok: false,
        error: `Za dużo pytań w krótkim czasie. Spróbuj ponownie ${formatWait(retryAfterSeconds(res))}.`,
      };
    case 503:
      if (code === "budget_exhausted") {
        return {
          ok: false,
          error: "Dzienny limit kosztów agenta został wyczerpany. Wróć jutro — chętnie odpowiem.",
        };
      }
      return {
        ok: false,
        error: "Agent jest chwilowo niedostępny. Spróbuj ponownie za kilka minut.",
      };
    default:
      return { ok: false, error: "Coś poszło nie tak po stronie serwera. Spróbuj ponownie." };
  }
}

export function ChatClient() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Przewiń do najnowszej wiadomości / wskaźnika „pisze…”.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  const trimmedLength = input.trim().length;
  const overLimit = input.length > MAX_CHARS;
  const canSend = !pending && trimmedLength > 0 && !overLimit;

  async function send(text: string) {
    const message = text.trim();
    if (!message || pending || message.length > MAX_CHARS) return;

    const userMessage: Message = { id: ++messageSeq, role: "user", text: message };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setError(null);
    setPending(true);

    const result = await postChat(message, conversationId);
    setPending(false);

    if (result.ok) {
      setConversationId(result.conversationId);
      setMessages((prev) => [
        ...prev,
        { id: ++messageSeq, role: "assistant", text: result.answer },
      ]);
    } else {
      if (result.unauthorized) {
        router.replace("/");
        return;
      }
      // Wycofujemy niewysłane pytanie i oddajemy treść do pola, żeby można było ponowić.
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
      setInput((current) => (current ? current : message));
      setError(result.error);
    }
    textareaRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) void send(input);
    }
  }

  function newConversation() {
    setMessages([]);
    setConversationId(null);
    setError(null);
    setInput("");
    textareaRef.current?.focus();
  }

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/session", { method: "DELETE", credentials: "same-origin" });
    } catch {
      // Nawet przy błędzie sieci wracamy na ekran wejścia.
    }
    router.replace("/");
  }

  const counterId = "chat-input-counter";
  const nearLimit = input.length > MAX_CHARS * 0.9;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-end gap-2 pb-3">
        <button
          type="button"
          onClick={newConversation}
          disabled={pending || (messages.length === 0 && !conversationId)}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          Nowa rozmowa
        </button>
        <button
          type="button"
          onClick={() => void logout()}
          disabled={loggingOut}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {loggingOut ? "Wylogowuję…" : "Wyloguj"}
        </button>
      </div>

      <div
        className="flex min-h-64 flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-zinc-200 bg-zinc-50 p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900/50"
        tabIndex={0}
        aria-label="Historia rozmowy"
      >
        {messages.length === 0 && !pending ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              Zadaj pytanie o doświadczenie, projekty lub umiejętności Mateusza. Możesz zacząć od
              jednej z propozycji:
            </p>
            <ul className="flex flex-col gap-2 sm:grid sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => void send(s)}
                    className="h-full w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-left text-sm hover:border-indigo-500 hover:bg-indigo-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-indigo-400 dark:hover:bg-indigo-950/40"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <ol role="log" aria-live="polite" aria-relevant="additions" aria-label="Wiadomości" className="flex flex-col gap-4">
          {messages.map((m) => (
            <li
              key={m.id}
              className={m.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-white dark:bg-indigo-500 dark:text-zinc-950"
                    : "max-w-[85%] rounded-2xl rounded-bl-sm border border-zinc-200 bg-white px-4 py-2.5 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                }
              >
                <span className="sr-only">{m.role === "user" ? "Ty: " : "Agent: "}</span>
                {m.role === "user" ? (
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                ) : (
                  <MessageText text={m.text} />
                )}
              </div>
            </li>
          ))}
        </ol>

        <div role="status" aria-live="polite">
          {pending ? (
            <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
              <span aria-hidden="true" className="flex gap-1">
                <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
                <span className="size-1.5 animate-bounce rounded-full bg-current" />
              </span>
              Agent pisze…
            </div>
          ) : null}
        </div>
        <div ref={bottomRef} />
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          {error}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2">
        <label htmlFor="chat-input" className="text-sm font-medium">
          Twoje pytanie
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="chat-input"
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            maxLength={MAX_CHARS}
            placeholder="Np. Jakie masz doświadczenie z Next.js?"
            aria-describedby={`${counterId} chat-input-hint`}
            aria-invalid={overLimit ? true : undefined}
            className="max-h-48 min-h-[3rem] flex-1 resize-y rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-indigo-400"
          />
          <button
            type="submit"
            disabled={!canSend}
            className="rounded-xl bg-indigo-600 px-4 py-3 text-base font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:text-zinc-950 dark:hover:bg-indigo-400"
          >
            Wyślij
          </button>
        </div>
        <div className="flex justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          <span id="chat-input-hint">Enter — wyślij, Shift+Enter — nowa linia</span>
          <span
            id={counterId}
            className={nearLimit ? "font-medium text-amber-700 dark:text-amber-300" : undefined}
          >
            {input.length}/{MAX_CHARS}
            <span className="sr-only"> znaków</span>
          </span>
        </div>
      </form>
    </div>
  );
}
