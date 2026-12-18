# 2026-12-17 · Ask composer at the foot and text fields at 14px

- **Done:** on the ask screen the conversation fills the screen, so the question field sits at the foot of the window before the first answer too. Text fields use 14px (`--text-ui`), like buttons and dropdowns, and 16px on touch screens: the ask composer, the home question field, the impact search and the experts search. The controls table of `docs/system-design.html` gets a "Muestra" column with a live sample of every control. PR #52.
- **Skill (`aws-amplify`):** the pre-deploy checklist (credentials with `app list`, a local build, a clean working tree) and the production deploy.
- **Decision:** the owner chose 14px for every text field so they match the rest of the interface. The 16px rule stays only for touch screens, where phones zoom in on focus below 16px.
- **Checked:** Chromium at 1440 and 375px, dark and light, locally and in production: every field 40px high (48px for the experts search), 14px on desktop and 16px on touch, no horizontal scroll. In production the composer sits 32px above the window foot with a short conversation. Each sample in the document measures what its row says. `design-system-guardian` ran twice; its findings are fixed in the PR. Lint, build and `check:docs` pass.
- **Not checked:** a long streamed answer in production, to avoid spending on Bedrock. The pinned composer was checked locally with a tall answer added to the page.
- **Deployed:** to production from `fix/ask-composer-bottom` (main with #52, before it was merged), deployment `3v2bgusd4v`: 49s, no new migrations, `/health` and the site answer 200.

## Problems

- **The ask field sat right under a short answer.** The sticky composer of #48 only pins once the conversation is taller than the window. Fix: the chat section is a flex column that fills the screen, with the composer pushed to its foot.
- **Fields looked bigger than everything around them.** Text fields used 16px everywhere and the home field 17px, while buttons and dropdowns use 14px. Fix: 14px, with 16px kept for touch screens.

## Next

- Update the design system artifact on claude.ai: text fields at 14px, and the control samples.
- The top bar search stays at 13px for the 36px top bar; confirm it is intended.
