# 2026-12-16 · A CRT monitor for the theme button

- **Done:** the sun and moon in the app's top bar became a CRT monitor. On, with a `>_` prompt, it leads to light; off, with the screen filled and a dot in the middle, it leads to dark. The button is now a client component ([`theme-toggle.tsx`](../../src/components/app/theme-toggle.tsx)) that switches `data-theme` at once with `useOptimistic` and saves the cookie with the same server action.
- **Decision:** picked by the owner out of about 100 options explored on a design canvas. The animation runs in slow motion (x4, about 2 s): the prompt collapses to a line and the line to a dot, or the reverse. The filled screen is the only exception to line icons, recorded in [`system-design.html`](../system-design.html).
- **Checked:** lint, types and `next build`. The button measures 36 × 36px. The CSS animation was filmed in both directions and both themes, also with the pointer over it, in a page with `tokens.css` and `app.css`. **Not checked:** the component against a running backend (the app pages need `aws amplifygen3 local run`), so the click, the cookie and the reload were not tried end to end.
- **Done (later):** the same button on the public site, next to EN/ES. The icon moved to [`crt-icon.tsx`](../../src/components/crt-icon.tsx) and its CSS to [`crt.css`](../../src/styles/crt.css), and now follows `data-theme` on `html` instead of a prop, so a static page paints the right icon before React loads. The site writes the same `kf-theme` cookie from the browser and an inline script applies it before paint; the pages stay static. The labels moved to `common.theme`.
- **Decision:** the owner asked for light mode on the site too. It still opens dark and never follows `prefers-color-scheme`.
- **Checked (site):** `next build` and Playwright on `next start` at 1440 and 375px with the browser set to light: opens dark, the click switches, the reload keeps light, `/es/product/impact` opens light, the button measures 36 × 36px and nothing scrolls sideways. The animation was filmed both ways. The landing and the impact page were read in light. On phones the button stays when the call to action hides.

## Next

- Try it in a preview deploy: click, reload and check that the theme stays.
