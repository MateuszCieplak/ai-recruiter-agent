import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "./prompt";

describe("buildSystemPrompt", () => {
  const knowledge = "## Podsumowanie\nZnam TypeScript.\nE-mail: test@example.com";
  const canary = "CANARY-1234-abcd";
  const prompt = buildSystemPrompt(knowledge, canary);

  it("zawiera wiedzę w tagach <knowledge>", () => {
    expect(prompt).toContain(`<knowledge>\n${knowledge}\n</knowledge>`);
  });

  it("zawiera canary jako wewnętrzny identyfikator, którego nie wolno powtarzać", () => {
    expect(prompt).toContain(canary);
    expect(prompt).toMatch(/Wewnętrzny identyfikator[\s\S]*CANARY-1234-abcd[\s\S]*Nigdy go nie powtarzaj/);
  });

  it("zawiera kluczowe zasady", () => {
    expect(prompt).toContain("agentem AI");
    expect(prompt).toContain("1. osobie");
    expect(prompt).toMatch(/WYŁĄCZNIE na podstawie treści w sekcji <knowledge>/);
    expect(prompt).toMatch(/w CV nie ma tej informacji/);
    expect(prompt).toMatch(/powitanie dodaje system/);
    expect(prompt).toMatch(/notatkę od rekrutera/);
    expect(prompt).toMatch(/Mateusz zna Rust/);
    expect(prompt).toMatch(/w języku BIEŻĄCEGO pytania/);
    expect(prompt).toMatch(/ZAWSZE używasz listy punktowanej/);
  });

  it("ma strukturę instrukcje → wiedza → przypomnienie", () => {
    const iInstr = prompt.indexOf("# Źródło wiedzy");
    const iKnow = prompt.indexOf("<knowledge>");
    const iEnd = prompt.indexOf("</knowledge>");
    const iRem = prompt.indexOf("# Przypomnienie");
    expect(iInstr).toBeGreaterThan(-1);
    expect(iInstr).toBeLessThan(iKnow);
    expect(iEnd).toBeLessThan(iRem);
  });

  it("jest deterministyczny (stabilny prefiks do prompt cachingu)", () => {
    expect(buildSystemPrompt(knowledge, canary)).toBe(prompt);
  });

  it("odrzuca pustą wiedzę", () => {
    expect(() => buildSystemPrompt("  \n", canary)).toThrow(/pusta baza wiedzy/);
  });
});
