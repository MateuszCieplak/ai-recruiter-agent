import { readFileSync } from "node:fs";
import path from "node:path";

/** Ścieżka względem katalogu projektu (process.cwd()). */
export const KNOWLEDGE_RELATIVE_PATH = "knowledge/profile.md";

let cachedKnowledge: string | null = null;

/** Wczytuje knowledge/profile.md (raz na proces, potem z cache w module). */
export function getKnowledge(): string {
  if (cachedKnowledge !== null) return cachedKnowledge;
  const file = path.join(process.cwd(), KNOWLEDGE_RELATIVE_PATH);
  let content: string;
  try {
    content = readFileSync(file, "utf8");
  } catch (err) {
    throw new Error(
      `Nie można wczytać bazy wiedzy: brak lub nieczytelny plik ${KNOWLEDGE_RELATIVE_PATH} ` +
        `(szukano w ${file}). Utwórz plik profilu kandydata.`,
      { cause: err },
    );
  }
  if (!content.trim()) {
    throw new Error(`Baza wiedzy ${KNOWLEDGE_RELATIVE_PATH} jest pusta.`);
  }
  cachedKnowledge = content.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  return cachedKnowledge;
}

/** Zwraca treść sekcji „## Podsumowanie” (bez nagłówka), do następnego nagłówka poziomu 1–2. */
export function getSummary(): string {
  const lines = getKnowledge().split("\n");
  const start = lines.findIndex((l) => /^##\s+Podsumowanie\s*$/i.test(l.trim()));
  if (start === -1) {
    throw new Error(`W ${KNOWLEDGE_RELATIVE_PATH} brak sekcji „## Podsumowanie”.`);
  }
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) break;
    out.push(line);
  }
  const summary = out.join("\n").trim();
  if (!summary) {
    throw new Error(`Sekcja „## Podsumowanie” w ${KNOWLEDGE_RELATIVE_PATH} jest pusta.`);
  }
  return summary;
}

/** Tylko do testów. */
export function resetKnowledgeCache(): void {
  cachedKnowledge = null;
}
