# 2026-12-17 · Fixes from the design system audit

- **Done:** one `.btn` for the app and the public site in [`controls.css`](../../src/styles/controls.css), with `primary`, `small`, `lg`, `icon` and `glow` variants. The node panel buttons on the map are 32px, the top bar of the site has no glow, the map filter matches the zoom buttons, the question chips use the radius and inverse tokens, and `landing.css` uses spacing and radius tokens on the 4px grid.
- **Tokens:** added `--type-small`, `--type-button`, `--type-code`, a light `--glow` and four landing exception tokens (`--control-hero`, `--pad-hero`, `--radius-panel`, `--radius-field`). [`system-design.html`](../system-design.html) lists them.
- **Checked:** every button, chip and form control of `/`, `/es` and `/developers/mcp` measured with Playwright at 1440 and 375px in both themes; no sideways scroll at 375px; full-page before and after screenshots compared. Lint and `check:docs` pass. **Not checked:** the app screens in a browser, because they need the Amplify backend locally.
- **Numbers:** literal spacing in `landing.css` went from 112 to 51 declarations, all on the grid or documented; literal radii from 22 to 0.

## Next

- Copy the new tokens into the design system artifact, which is the first source.
