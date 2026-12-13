/** Sections of a workspace, in the order of the sidebar. Shared by server and browser code. */
export const SECTIONS = ["home", "map", "ask", "impact", "features", "experts"] as const;
export type Section = (typeof SECTIONS)[number] | "settings" | "node";

export const SIDEBAR_ID = "sidebar";
export const SEARCH_ID = "search";
