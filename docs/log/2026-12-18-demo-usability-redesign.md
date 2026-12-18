# 2026-12-18 · Demo redesign after a usability test

- **Done:** the redesign that came out of a live usability test of the demo (branch `claude/project-thread-1jbrdm`).
  - Same expert everywhere: unsure links (< 0.60) no longer bring people, and the owner's contact goes first. Before, Experts, Impact and the chat named three different people for the same table.
  - Real dates: "No recent activity" with "no commits since <date>" instead of "180 days" next to an old commit. Commits instead of "0 reviews". The bus factor column is gone from People.
  - Navigation by task: Home, Ask, Impact, Features, People, Map. "Experts" is now "People". The top bar is a "Go to…" search with Ctrl K.
  - Home leads with the first finding of the khipu and one primary action (see what breaks); the cards that repeated the menu are gone.
  - Impact and chat answers open with one sentence: the risk and its cause. The cord drawing needs 3 or more systems.
  - Khipu: a checkbox, on by default, keeps only the systems that share data.
  - Features: grouped by domain, and Spanish names (`es_name`) from the summaries Lambda.
- **Checked:** `tsc`, `npm run lint`, `npm run build`, `npm run test:unit` (14/14), the summaries tests in `functions/`. The design-system-guardian review, with its findings fixed. **Not checked:** the screens with real data, because the backend URL and key are not available outside Amplify. `functions/test/api.test.mjs` needs a live database and failed here on `fetch failed`, as before this change.

## Next

- Deploy a preview and walk the six screens in ES and EN.
- Deploy the summaries Lambda and rescan the demo so features get their Spanish names (costs Bedrock).
