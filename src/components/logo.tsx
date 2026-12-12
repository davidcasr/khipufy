export function Logo({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--inverse)" />
      <path
        d="M10 8.5V23.5M10 17.5L20 9M14 14.1L20 23"
        fill="none"
        stroke="var(--on-inverse)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="9" r="3" fill="var(--on-inverse)" />
      <circle cx="20" cy="23" r="3" fill="var(--on-inverse)" />
      <circle cx="10" cy="17.5" r="3" fill="var(--on-inverse)" />
    </svg>
  );
}
