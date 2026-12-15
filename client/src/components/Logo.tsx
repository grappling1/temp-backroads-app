type LogoProps = {
  variant?: "light" | "dark";
  compact?: boolean;
};

export function Logo({ variant = "light", compact = false }: LogoProps) {
  const text = variant === "light" ? "#FFFFFF" : "#081B2D";
  return (
    <div className="logo" style={{ display: "flex", alignItems: "center", gap: compact ? 10 : 12 }}>
      <svg width={compact ? 34 : 40} height={compact ? 34 : 40} viewBox="0 0 40 40" aria-hidden="true">
        <defs>
          <linearGradient id="tg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E5BD6B" />
            <stop offset="100%" stopColor="#C9A34E" />
          </linearGradient>
        </defs>
        <rect x="1.5" y="1.5" width="37" height="37" rx="9" fill="none" stroke="url(#tg)" strokeWidth="2" />
        <path
          d="M11 12.5h18M20 12.5v16.5"
          stroke="url(#tg)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M13.5 28.5c2.2-3.4 5-5 6.5-5s4.3 1.6 6.5 5"
          stroke="url(#tg)"
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <div style={{ lineHeight: 1.05 }}>
          <div
            className="brand-serif"
            style={{
              color: text,
              fontSize: "0.98rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            Treydora Credit
          </div>
          <div
            className="brand-serif"
            style={{
              color: variant === "light" ? "#E5BD6B" : "#C9A34E",
              fontSize: "0.98rem",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            Intelligence
          </div>
        </div>
      )}
    </div>
  );
}
