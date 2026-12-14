/**
 * Slugs of the public example companies. Each one is also its address: /app/<slug>. Safe for the browser.
 * Only the first one is in every environment: the rest exist where seed-demo.mjs created them.
 */
export const DEMOS = ["demo", "demo-bank"] as const;
export type Demo = (typeof DEMOS)[number];
