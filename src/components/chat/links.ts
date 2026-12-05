/**
 * Linki w odpowiedziach agenta. Klikalne są WYŁĄCZNIE adresy z listy zaufanych (z bazy wiedzy),
 * żeby prompt injection nie mógł podsunąć rekruterowi obcego linku – reszta zostaje zwykłym tekstem.
 */

const ALLOWED: { host: string; pathPrefix?: string }[] = [
  { host: "mateuszcieplak.com" },
  { host: "github.com", pathPrefix: "/MateuszCieplak" },
  { host: "mateuszcieplak.github.io" },
  { host: "linkedin.com", pathPrefix: "/in/mateusz-cieplak-dev" },
  { host: "loveandhate.pl" },
  { host: "hadat.com" },
  { host: "foxbud.pl" },
  { host: "profitway.pl" },
  { host: "max-pak.pl" },
  { host: "mateusz-cieplak-agent.vercel.app" },
];

export const CONTACT_EMAIL = "fd.mateusz.cieplak@gmail.com";

/** Zwraca znormalizowany adres https, jeśli jest na liście zaufanych; inaczej null. */
export function safeHref(raw: string): string | null {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const ok = ALLOWED.some(
    (a) => a.host === host && (!a.pathPrefix || url.pathname.toLowerCase().startsWith(a.pathPrefix.toLowerCase())),
  );
  if (!ok) return null;
  url.protocol = "https:";
  return url.toString();
}

export type InlineToken =
  | { type: "text"; text: string }
  | { type: "bold"; tokens: InlineToken[] }
  | { type: "link"; text: string; href: string };

const HOSTS = ALLOWED.map((a) => a.host.replace(/[.-]/g, (c) => `\\${c}`)).join("|");
// Kolejność: **pogrubienie** | [tekst](url) | e-mail kontaktowy | pełny URL | goła domena z listy.
const INLINE_RE = new RegExp(
  [
    String.raw`\*\*(.+?)\*\*`,
    String.raw`\[([^\]\n]+)\]\(([^)\s]+)\)`,
    `(${CONTACT_EMAIL.replace(/\./g, "\\.")})`,
    String.raw`(https?:\/\/[^\s<>()\[\]]*[^\s<>()\[\].,;:!?'"”])`,
    String.raw`\b((?:www\.)?(?:${HOSTS})(?:\/[^\s<>()\[\]]*[^\s<>()\[\].,;:!?'"”])?)`,
  ].join("|"),
  "gi",
);

function linkOrText(text: string, target: string): InlineToken {
  const href = safeHref(target);
  return href ? { type: "link", text, href } : { type: "text", text };
}

export function tokenizeInline(input: string, allowBold = true): InlineToken[] {
  const out: InlineToken[] = [];
  let last = 0;
  for (const m of input.matchAll(INLINE_RE)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ type: "text", text: input.slice(last, start) });
    const [whole, bold, mdText, mdUrl, email, url, bare] = m;
    if (bold !== undefined) {
      out.push(allowBold ? { type: "bold", tokens: tokenizeInline(bold, false) } : { type: "text", text: whole });
    } else if (mdText !== undefined) {
      const href = safeHref(mdUrl);
      out.push(href ? { type: "link", text: mdText, href } : { type: "text", text: `${mdText} (${mdUrl})` });
    } else if (email !== undefined) {
      out.push({ type: "link", text: email, href: `mailto:${CONTACT_EMAIL}` });
    } else {
      const target = url ?? bare;
      out.push(linkOrText(target, target));
    }
    last = start + whole.length;
  }
  if (last < input.length) out.push({ type: "text", text: input.slice(last) });
  return out;
}
