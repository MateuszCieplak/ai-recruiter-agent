import type { ReactNode } from "react";
import { tokenizeInline, type InlineToken } from "./links";

// Bezpieczne renderowanie odpowiedzi modelu: wyłącznie elementy React z tekstem
// (React sam escapuje treść). Żadnego dangerouslySetInnerHTML ani parsera HTML.
// Obsługujemy tylko: akapity, nowe linie, proste listy (-, *, •, 1.), **pogrubienie** i linki
// z listy zaufanych adresów (patrz links.ts) – obce adresy zostają zwykłym tekstem.

type Block =
  | { kind: "p"; lines: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] };

const UL_RE = /^\s*[-*•]\s+(.*)$/;
const OL_RE = /^\s*\d{1,3}[.)]\s+(.*)$/;

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  for (const line of lines) {
    const last = blocks.at(-1);
    const ul = UL_RE.exec(line);
    const ol = ul ? null : OL_RE.exec(line);

    if (ul) {
      if (last?.kind === "ul") last.items.push(ul[1]);
      else blocks.push({ kind: "ul", items: [ul[1]] });
    } else if (ol) {
      if (last?.kind === "ol") last.items.push(ol[1]);
      else blocks.push({ kind: "ol", items: [ol[1]] });
    } else if (line.trim() === "") {
      // Pusta linia kończy bieżący blok.
      if (last && !(last.kind === "p" && last.lines.length === 0)) {
        blocks.push({ kind: "p", lines: [] });
      }
    } else if (last?.kind === "p") {
      last.lines.push(line);
    } else {
      blocks.push({ kind: "p", lines: [line] });
    }
  }
  return blocks.filter((b) => (b.kind === "p" ? b.lines.length > 0 : b.items.length > 0));
}

function renderTokens(tokens: InlineToken[], keyPrefix = ""): ReactNode[] {
  return tokens.map((t, i) => {
    const key = `${keyPrefix}${i}`;
    if (t.type === "bold") return <strong key={key}>{renderTokens(t.tokens, `${key}-`)}</strong>;
    if (t.type === "link") {
      const external = !t.href.startsWith("mailto:");
      return (
        <a
          key={key}
          href={t.href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="font-medium text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent"
        >
          {t.text}
        </a>
      );
    }
    return t.text;
  });
}

function renderInline(text: string): ReactNode[] {
  return renderTokens(tokenizeInline(text));
}

export function MessageText({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <div className="flex flex-col gap-2 break-words">
      {blocks.map((block, i) => {
        if (block.kind === "ul") {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-accent">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === "ol") {
          return (
            <ol key={i} className="list-decimal space-y-1.5 pl-5 marker:text-accent">
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {renderInline(block.lines.join("\n"))}
          </p>
        );
      })}
    </div>
  );
}
