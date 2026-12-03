export function CodeBlock({ code, label }: { code: string; label: string }) {
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-xs font-medium text-zinc-600 dark:text-zinc-400">{label}</figcaption>
      <pre
        tabIndex={0}
        className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-sm leading-relaxed text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <code>{code}</code>
      </pre>
    </figure>
  );
}
