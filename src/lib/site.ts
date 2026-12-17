/** Public address of this environment, used in metadata and in the links of account emails. */
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const demoUrl = process.env.NEXT_PUBLIC_DEMO_URL ?? "/app/demo";
/** The demo in the language of the page that links to it, through a route that saves that language. */
export function demoIn(locale: string, screen = ""): string {
  if (!demoUrl.startsWith("/")) return `${demoUrl}${screen}`;
  return `/api/demo/${locale}${screen ? `?screen=${encodeURIComponent(screen)}` : ""}`;
}
export const showGithub = process.env.NEXT_PUBLIC_SHOW_GITHUB === "true";
export const githubUrl = "https://github.com/davidcasr/khipufy";
export const youtubeUrl = "https://www.youtube.com/@khipufy";
export const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hi@khipufy.com";
/** With www: MCP clients do not follow the redirect of the bare domain. */
export const mcpCommand = "claude mcp add --transport http khipufy https://www.khipufy.com/api/mcp/demo";
