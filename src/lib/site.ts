/** Public address of this environment, used in metadata and in the links of account emails. */
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const demoUrl = process.env.NEXT_PUBLIC_DEMO_URL ?? "/app/demo";
export const showGithub = process.env.NEXT_PUBLIC_SHOW_GITHUB === "true";
export const githubUrl = "https://github.com/davidcasr/khipufy";
export const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
