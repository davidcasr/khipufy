import type { Locale } from "@/i18n";

/** Public pages that share one template. Their text is in `pages` of each dictionary. */
export const SITE_PAGES = {
  impact: "/product/impact",
  experts: "/product/experts",
  features: "/product/features",
  map: "/product/map",
  mcp: "/developers/mcp",
  accuracy: "/developers/accuracy",
  security: "/security",
} as const;

export type PageKey = keyof typeof SITE_PAGES;
export type SitePath = "" | "/privacy" | (typeof SITE_PAGES)[PageKey];

export const PRODUCT_PAGES = ["impact", "experts", "features", "map"] as const satisfies readonly PageKey[];
export const DEVELOPER_PAGES = ["mcp", "accuracy"] as const satisfies readonly PageKey[];

/** Address of a public page in each language: English at the root, Spanish under /es. */
export function localePath(locale: Locale, path: SitePath = ""): string {
  return (locale === "es" ? `/es${path}` : path) || "/";
}
