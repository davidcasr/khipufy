# 2026-12-17 · Sign in as a secondary button in the top bar

- **Done:** "Sign in" in the top bar of the public site is now a secondary `.btn` of 36px, like the language switch and the theme button next to it, instead of a grey text link. The folded menu already used that button, so both widths now match. "Try the live demo" stays the only primary button.
- **Fixed:** [`system-design.html`](../system-design.html) still said that "See how it works" is underlined. It has been a 32px ghost button with an arrow since PR #41.
- **Checked:** lint and `check:docs`. In `next dev`, the button measures 36px at 1440px in dark and light, hides at 900 and 375px where the folded menu brings its own, and the page doesn't scroll sideways.
