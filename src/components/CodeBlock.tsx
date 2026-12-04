export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="font-mono text-xs tracking-wide text-muted">{label}</figcaption>
      <pre
        tabIndex={0}
        className="overflow-x-auto rounded-xl border border-line bg-[#0b0d0d] p-4 font-mono text-sm leading-relaxed text-ink-soft"
      >
        <code>{code}</code>
      </pre>
    </figure>
  );
}
