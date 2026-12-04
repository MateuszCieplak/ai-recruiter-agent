// Monogram „MC” z mateuszcieplak.com – ścieżki jak na układzie scalonym.
export function LogoMark({ id, className = "" }: { id: string; className?: string }) {
  const stroke = `${id}-stroke`;
  const fill = `${id}-fill`;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={stroke} x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a3efe1" />
          <stop offset="0.5" stopColor="#62cbb8" />
          <stop offset="1" stopColor="#2f9e8b" />
        </linearGradient>
        <linearGradient id={fill} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1b2725" />
          <stop offset="1" stopColor="#0f1111" />
        </linearGradient>
      </defs>
      <g stroke="#62cbb8" strokeWidth="1.5" strokeLinecap="round" opacity="0.7">
        <path d="M1 19.5h2.5M1 28.5h2.5M44.5 19.5H47M44.5 28.5H47M19.5 1v2.5M28.5 1v2.5M19.5 44.5V47M28.5 44.5V47" />
      </g>
      <path d="M15 3.5h18L44.5 15v18L33 44.5H15L3.5 33V15Z" fill={`url(#${fill})`} stroke={`url(#${stroke})`} strokeWidth="1.5" />
      <g fill="none" stroke={`url(#${stroke})`} strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round">
        <path className="logo-trace" pathLength={1} d="M10 31.5v-15l6.5 8 6.5-8v15" />
        <path className="logo-trace" pathLength={1} d="M37.4 19.6a6.2 6.2 0 1 0 0 8.8" />
      </g>
      <g fill="#0f1111" stroke="#62cbb8" strokeWidth="1.4">
        <circle cx="10" cy="31.5" r="2" />
        <circle cx="23" cy="31.5" r="2" />
        <circle cx="37.4" cy="19.6" r="2" />
        <circle cx="37.4" cy="28.4" r="2" />
      </g>
    </svg>
  );
}

export function Logo({ id, label = "Mateusz Cieplak" }: { id: string; label?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark id={id} className="size-9 shrink-0 transition-transform duration-300 group-hover:rotate-[-6deg]" />
      <span className="font-semibold tracking-tight">
        {label}
        <span aria-hidden="true" className="caret ml-0.5 font-mono text-accent">
          _
        </span>
      </span>
    </span>
  );
}
