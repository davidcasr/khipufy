/** Sections of a workspace, in the order of the sidebar. Shared by server and browser code. */
/** By task, from the quickest answer to the most open exploration. */
export const SECTIONS = ["home", "ask", "impact", "features", "experts", "map"] as const;
export type Section = (typeof SECTIONS)[number] | "settings" | "node";

export const SIDEBAR_ID = "sidebar";
