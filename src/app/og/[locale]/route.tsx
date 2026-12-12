import { ImageResponse } from "next/og";
import { getDictionary, isLocale } from "@/i18n";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ locale: "en" }, { locale: "es" }];
}

// The image renderer does not read CSS variables: these repeat --bg, --text and --text-muted.
const BG = "#0A0A0A";
const TEXT = "#EDEDED";
const MUTED = "#A1A1A1";

export async function GET(_: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const { meta, common } = getDictionary(isLocale(locale) ? locale : undefined);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: BG,
          color: TEXT,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect x="2" y="2" width="28" height="28" rx="7" fill={TEXT} />
            <path
              d="M10 8.5V23.5M10 17.5L20 9M14 14.1L20 23"
              fill="none"
              stroke={BG}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="20" cy="9" r="3" fill={BG} />
            <circle cx="20" cy="23" r="3" fill={BG} />
            <circle cx="10" cy="17.5" r="3" fill={BG} />
          </svg>
          {common.brand}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 84, letterSpacing: -3, lineHeight: 1.05 }}>{meta.ogTitle}</div>
          <div style={{ fontSize: 32, lineHeight: 1.4, color: MUTED }}>{meta.description}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
