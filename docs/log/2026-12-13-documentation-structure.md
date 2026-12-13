# 2026-12-13 · Documentation structure

- **Done:** `docs/` with features, decisions and this log, plus the rules and the skill that keep them in order. `npm run check:docs` checks links, names, lengths and titles on every PR.
- **Decisions:**
  - The private work log was condensed into these entries, in English and without personal data. From now on, each session adds one file.
  - `CLAUDE.md` now imports `AGENTS.md`. Claude Code reads only `CLAUDE.md` when both exist, so the Next.js notes were not being loaded.
- **Not checked:** the automatic check can't tell whether a document is up to date. That stays in the PR review.
