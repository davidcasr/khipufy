# Public site

The landing page and seven pages that explain the product, in English and Spanish, with a shared menu and footer.

## Pages

| Page | Address | Where its facts come from |
| --- | --- | --- |
| Landing | `/` | |
| Impact analysis | `/product/impact` | The change plan of the live demo |
| Experts and risk | `/product/experts` | [Graph queries](graph-queries.md) |
| Features | `/product/features` | [Summaries](summaries.md) |
| Ecosystem map | `/product/map` | Table access of the live demo |
| MCP server | `/developers/mcp` | [MCP server](mcp-server.md) |
| Measured accuracy | `/developers/accuracy` | [Scan accuracy](scan-accuracy.md) |
| Security | `/security` | [Security and privacy](../../README.md#security-and-privacy) |
| Privacy | `/privacy` | |

Spanish adds `/es` in front. All of them are static, and any other address under `/product` or `/developers` is a 404.

## Add a page

1. Add its key and address to [`site-pages.ts`](../../src/lib/site-pages.ts). The sitemap, the menu and the footer read it from there.
2. Write its text under the same key of `pages`, in both dictionaries. `description` is for search engines: keep it under 160 characters.
3. Add its drawing to [`page-art.tsx`](../../src/components/landing/page-art.tsx).
4. Outside `/product` and `/developers`, add its route in `(en)` and `(es)`, like `security`.

## Rules and edge cases

- **Say only what works today.** Each page has a section with its limits. When a limit or a result changes in the docs above, change the page in the same PR.
- **The text of the demo is copied by hand.** If the demo is scanned again, compare the hero, the use cases and the impact and map pages with it.
- **The hero asks what the demo answers.** Its three questions use the live demo, Astronomy Shop, and its facts come from the hand-labeled answers in [`astronomy-shop.mjs`](../../tests/accuracy/astronomy-shop.mjs).
- **One story, the demo's.** The Slack conversation, the five steps and the use cases use the same repos, code and people as the live demo (`accounting.order`, `legacy-backoffice`, Ramiro V. and Lucia F.). The code in the "Scan" step is copied from `khipufy-demo`.
- **What isn't built shows only what exists.** "Stay current" keeps its "soon" badge and its visual shows the manual Rescan, not a merge that never happened.
- **The demo opens in the page's language.** Every demo link of the site goes through `/api/demo/{locale}`, which saves the language in the same cookie as the app's switch and redirects to the demo, or to one of its screens with `?screen=/map`. Only a path of the demo is accepted there. With `NEXT_PUBLIC_DEMO_URL` pointing at another site, the links go straight to it.
- **Nothing waits for a scroll.** Every section and every FAQ answer is visible on load, so a capture of the whole page shows all of it. Animations only add motion to what is already there.
- **No prices.** The site says that it is free while in early access, on the sign-up page only.
- **Menu:** on screens over 1000px, panels that open when the mouse is over them, or with a press on touch and keyboard. Under that width, one folded list. Moving the mouse away, Escape, a press outside or moving the focus out closes it. Without JavaScript, the footer has every link.
- **Theme:** dark on every first visit, whatever the system setting. The CRT button next to EN/ES switches to light and saves the same `kf-theme` cookie as the app, so the choice follows the visitor across pages, reloads and into the app. The pages stay static: an inline script in [`document.tsx`](../../src/components/landing/document.tsx) applies the cookie before paint.
- **GitHub** shows in the footer only with `NEXT_PUBLIC_SHOW_GITHUB=true`.

## Key files

- [`chrome.tsx`](../../src/components/landing/chrome.tsx): menu groups and footer columns
- [`theme-switch.tsx`](../../src/components/landing/theme-switch.tsx): the theme button of the site
- [`menu.tsx`](../../src/components/landing/menu.tsx): how the menu opens and closes
- [`site-page.tsx`](../../src/components/landing/site-page.tsx): template of the seven pages
- [`site.ts`](../../src/lib/site.ts): contact address, YouTube channel and MCP command
