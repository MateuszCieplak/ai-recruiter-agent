import Link from "next/link";
import { Logo } from "./Logo";

/** Górny pasek jak na mateuszcieplak.com: logo + linki. */
export function SiteHeader({ current }: { current?: "chat" | "docs" }) {
  const links = [
    { href: "/chat", label: "Czat", key: "chat" },
    { href: "/docs", label: "REST i MCP", key: "docs" },
  ] as const;
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="group rounded-lg">
          <Logo id="logo-header" />
        </Link>
        <nav aria-label="Nawigacja">
          <ul className="flex items-center gap-5 text-sm text-ink-soft sm:gap-7">
            {links.map((l) => (
              <li key={l.key}>
                <Link
                  href={l.href}
                  aria-current={current === l.key ? "page" : undefined}
                  className={`transition-colors hover:text-ink ${current === l.key ? "text-accent" : ""}`}
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li className="hidden sm:block">
              <a href="https://mateuszcieplak.com" className="transition-colors hover:text-ink">
                Portfolio ↗
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
