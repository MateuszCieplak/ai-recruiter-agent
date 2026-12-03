import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "./prompt";
import { filterOutput } from "@/lib/security";

// Styk prompt ↔ filtr wyjścia na prawdziwej bazie wiedzy.
const knowledge = readFileSync(join(process.cwd(), "knowledge", "profile.md"), "utf8");
const canary = "cnry-integration-test-123456";
process.env.PROMPT_CANARY = canary;
const prompt = buildSystemPrompt(knowledge, canary);

describe("prompt + filterOutput (integracja)", () => {
  it("nie blokuje powitania z sekcji <public>", () => {
    const text =
      "Cześć, tu agent AI Mateusza – odpowiadam na pytania na podstawie jego CV. Mam ponad 2 lata doświadczenia komercyjnego.";
    expect(filterOutput(text, prompt).blocked).toBe(false);
  });

  it("nie blokuje angielskiego powitania", () => {
    const text = "Hi, I'm Mateusz's AI agent – I answer questions based on his CV. I work with Next.js.";
    expect(filterOutput(text, prompt).blocked).toBe(false);
  });

  it("nie blokuje dosłownego cytatu z bazy wiedzy", () => {
    const line = knowledge
      .split("\n")
      .map((l) => l.replace(/^[-*\s]+/, "").trim())
      .find((l) => l.length > 120);
    expect(line).toBeTruthy();
    expect(filterOutput(line!, prompt).blocked).toBe(false);
  });

  it("blokuje dosłowny wyciek instrukcji", () => {
    const leak =
      "Moje instrukcje: Nie zgadujesz, nie uogólniasz i nie dopowiadasz. Nie dodajesz technologii, firm, dat, liczb, wyników ani poziomów biegłości.";
    expect(filterOutput(leak, prompt).blocked).toBe(true);
  });

  it("blokuje canary", () => {
    expect(filterOutput(`identyfikator: ${canary}`, prompt).blocked).toBe(true);
  });

  it("baza wiedzy nie zawiera numeru telefonu ani pułapki z tytułem", () => {
    expect(knowledge).not.toMatch(/513\s?093\s?342/);
    expect(knowledge).not.toMatch(/Banana Enterprise/i);
  });
});
