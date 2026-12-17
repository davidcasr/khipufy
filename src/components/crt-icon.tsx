import "@/styles/crt.css";

/**
 * The CRT monitor of the theme buttons. Its state follows `data-theme` on `html` (see crt.css);
 * `moved` turns on the scanline animation, which only plays after a click.
 */
export function CrtIcon({ moved }: { moved: boolean }) {
  return (
    <svg className="crt" viewBox="0 0 16 16" aria-hidden="true" data-moved={moved ? "" : undefined}>
      <rect className="crt-screen" x="1.5" y="2" width="13" height="9.5" rx="2" />
      <rect x="1.5" y="2" width="13" height="9.5" rx="2" />
      <path d="M8 11.5V14.5M5.5 14.5H10.5" />
      <path className="crt-prompt" d="M4.5 5L6.5 6.75L4.5 8.5M8 8.5H11" />
      <path className="crt-scanline" d="M4 6.75H12" />
      <circle className="crt-dot" cx="8" cy="6.75" r="1.1" />
    </svg>
  );
}
