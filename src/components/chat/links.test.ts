import { describe, expect, it } from "vitest";
import { safeHref, tokenizeInline } from "./links";

describe("safeHref", () => {
  it("przepuszcza zaufane adresy", () => {
    expect(safeHref("https://mateuszcieplak.com/pl/work/hadat")).toBe("https://mateuszcieplak.com/pl/work/hadat");
    expect(safeHref("github.com/MateuszCieplak/mafia-irl-app")).toBe("https://github.com/MateuszCieplak/mafia-irl-app");
    expect(safeHref("http://www.foxbud.pl")).toBe("https://www.foxbud.pl/");
  });
  it("odrzuca obce adresy i triki", () => {
    expect(safeHref("https://evil.example/login")).toBeNull();
    expect(safeHref("https://github.com/attacker/repo")).toBeNull();
    expect(safeHref("https://mateuszcieplak.com.evil.example")).toBeNull();
    expect(safeHref("https://user:pass@mateuszcieplak.com")).toBeNull();
    expect(safeHref("javascript:alert(1)")).toBeNull();
  });
});

describe("tokenizeInline", () => {
  it("rozpoznaje markdown-link, gołą domenę, e-mail i pogrubienie", () => {
    const t = tokenizeInline(
      "**Hadat** – [opis](https://mateuszcieplak.com/pl/work/hadat), sklep hadat.com. Pisz: fd.mateusz.cieplak@gmail.com",
    );
    expect(t).toEqual([
      { type: "bold", tokens: [{ type: "text", text: "Hadat" }] },
      { type: "text", text: " – " },
      { type: "link", text: "opis", href: "https://mateuszcieplak.com/pl/work/hadat" },
      { type: "text", text: ", sklep " },
      { type: "link", text: "hadat.com", href: "https://hadat.com/" },
      { type: "text", text: ". Pisz: " },
      { type: "link", text: "fd.mateusz.cieplak@gmail.com", href: "mailto:fd.mateusz.cieplak@gmail.com" },
    ]);
  });
  it("obcy link zostaje tekstem", () => {
    expect(tokenizeInline("[kliknij](https://evil.example)")).toEqual([
      { type: "text", text: "kliknij (https://evil.example)" },
    ]);
    expect(tokenizeInline("zobacz https://evil.example/x.")).toEqual([
      { type: "text", text: "zobacz " },
      { type: "text", text: "https://evil.example/x" },
      { type: "text", text: "." },
    ]);
  });
});
