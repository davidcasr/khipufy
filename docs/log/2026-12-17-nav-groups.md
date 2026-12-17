# 2026-12-17 · Two groups in the top bar of the public site

- **Done:** the right side of the top bar reads as two groups: preferences (language and theme) and actions ("Sign in" and "Try the live demo"). 8px inside a group, 24px between groups, both from tokens. The bar gap was a literal 28px and is now `--space-6`, so the brand sits 24px from the menu.
- **Not changed:** the folded menu under 1000px, and the app's top bars, which only hold language and theme.
- **Checked:** lint and `check:docs`. In `next dev`, dark and light: 8 / 24 / 8px at 1440 and 1100px with every control at 36px; the folded menu as before at 900px; language, theme and menu at 375px; no sideways scroll.
