// Vera logo: five level bars whose tops trace a "V": a line of reading turned into
// sound. The mark works alone (app icon, favicon) or next to the wordmark.

export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="var(--vera-mark-bg, #85CED1)" />
      <g fill="var(--vera-mark-fg, #0D1322)">
        <rect x="5" y="6" width="3.4" height="20" rx="1.7" />
        <rect x="10.2" y="11" width="3.4" height="15" rx="1.7" />
        <rect x="15.4" y="17" width="3.4" height="9" rx="1.7" />
        <rect x="20.6" y="11" width="3.4" height="15" rx="1.7" />
        <rect x="25.8" y="6" width="3.4" height="20" rx="1.7" />
      </g>
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: size * 0.36 }}>
      <LogoMark size={size} />
      <span
        style={{
          fontFamily: "var(--font-ui)",
          fontWeight: 760,
          fontSize: size * 0.86,
          letterSpacing: "-0.02em",
          lineHeight: 1,
        }}
      >
        HeyVera
      </span>
    </span>
  );
}
