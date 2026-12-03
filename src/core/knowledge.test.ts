import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getKnowledge, getSummary, resetKnowledgeCache } from "./knowledge";

const FIXTURES = path.join(__dirname, "__fixtures__");

afterEach(() => {
  vi.restoreAllMocks();
  resetKnowledgeCache();
});

describe("knowledge", () => {
  it("getSummary zwraca treść sekcji „## Podsumowanie” (z podsekcjami, bez kolejnej sekcji)", () => {
    vi.spyOn(process, "cwd").mockReturnValue(FIXTURES);
    const summary = getSummary();
    expect(summary).toContain("Jestem testowym kandydatem.");
    expect(summary).toContain("Podsekcja należy do podsumowania.");
    expect(summary).not.toContain("## Podsumowanie");
    expect(summary).not.toContain("test@example.com");
  });

  it("cache'uje wiedzę w module", () => {
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(FIXTURES);
    const a = getKnowledge();
    cwd.mockReturnValue(path.join(FIXTURES, "nie-istnieje"));
    expect(getKnowledge()).toBe(a);
  });

  it("rzuca czytelny błąd, gdy brak profile.md", () => {
    vi.spyOn(process, "cwd").mockReturnValue(path.join(FIXTURES, "nie-istnieje"));
    expect(() => getKnowledge()).toThrow(/knowledge[\/]profile\.md/);
  });
});
