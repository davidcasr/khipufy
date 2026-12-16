# 2026-12-16 · A CRT monitor for the theme button

- **Done:** the sun and moon in the app's top bar became a CRT monitor. On, with a `>_` prompt, it leads to light; off, with the screen filled and a dot in the middle, it leads to dark. The button is now a client component ([`theme-toggle.tsx`](../../src/components/app/theme-toggle.tsx)) that switches `data-theme` at once with `useOptimistic` and saves the cookie with the same server action.
- **Decision:** picked by the owner out of about 100 options explored on a design canvas. The animation runs in slow motion (x4, about 2 s): the prompt collapses to a line and the line to a dot, or the reverse. The filled screen is the only exception to line icons, recorded in [`system-design.html`](../system-design.html).
- **Checked:** lint, types and `next build`. The button measures 36 × 36px. The CSS animation was filmed in both directions and both themes, also with the pointer over it, in a page with `tokens.css` and `app.css`. **Not checked:** the component against a running backend (the app pages need `aws amplifygen3 local run`), so the click, the cookie and the reload were not tried end to end.

## Next

- Try it in a preview deploy: click, reload and check that the theme stays.
