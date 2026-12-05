import { describe, expect, it } from "vitest";
import { detectLanguage, finalizeAnswer } from "./greeting";
import { GREETING_EN, GREETING_PL } from "./prompt";

describe("detectLanguage", () => {
  it("rozpoznaje polski", () => {
    expect(detectLanguage("Jakie masz doświadczenie z Next.js?")).toBe("pl");
    expect(detectLanguage("Znasz Go albo Rusta?")).toBe("pl");
  });
  it("rozpoznaje angielski", () => {
    expect(detectLanguage("What is your educational background?")).toBe("en");
    expect(detectLanguage("Tell me about Mafia IRL.")).toBe("en");
    expect(detectLanguage("Do you have experience with Kubernetes?")).toBe("en");
  });
});

describe("finalizeAnswer", () => {
  it("dodaje powitanie w języku pytania tylko w pierwszej turze", () => {
    expect(finalizeAnswer("Pracuję z Reactem.", "Z czym pracujesz?", true)).toBe(`${GREETING_PL}\n\nPracuję z Reactem.`);
    expect(finalizeAnswer("I work with React.", "What do you work with?", true)).toBe(`${GREETING_EN}\n\nI work with React.`);
    expect(finalizeAnswer("Pracuję z Reactem.", "A dalej?", false)).toBe("Pracuję z Reactem.");
  });
  it("nie dubluje powitania dopisanego przez model", () => {
    const out = finalizeAnswer(`${GREETING_PL}\n\nPracuję z Reactem.`, "Z czym pracujesz?", true);
    expect(out.split(GREETING_PL).length - 1).toBe(1);
    expect(finalizeAnswer(`${GREETING_PL}\n\nOK.`, "A dalej?", false)).toBe("OK.");
  });
  it("ukrywa nazwy wewnętrznych sekcji", () => {
    expect(finalizeAnswer("W <knowledge> nie mam tej informacji.", "x", false)).toBe("W CV nie mam tej informacji.");
  });
});

describe("truncateGracefully", () => {
  it("odcina niedokończoną linię i dodaje notkę w języku pytania", async () => {
    const { truncateGracefully } = await import("./agent");
    const out = truncateGracefully("- **A** – pełna linia\n- **B** – urwana w poł", "pl");
    expect(out).toBe("- **A** – pełna linia\n\n(Odpowiedź skrócona – dopytaj o konkretny punkt, by poznać szczegóły.)");
    expect(truncateGracefully("one line cut", "en")).toContain("(Answer shortened");
  });
});
