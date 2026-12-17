# 2026-12-17 · Search to pick what changes on the impact screen

- **Done:** the impact screen picks its node with a search field instead of a long native list: it matches the name or the repo, groups results by kind, shows how many links each node has and works with the keyboard. The kind of change is the shared segmented control. Before the first analysis, the screen suggests the most connected nodes and the recent analyses of this browser. See [impact-screen.md](../features/impact-screen.md).
- **Decision:** recent analyses live in `localStorage`, not in Postgres, to avoid a new table and RLS for a convenience list.
- **Fixed before the PR:** the first draft redefined `.segmented`, which would have restyled the experts, map and features screens. The `design-system-guardian` review also caught a missing focus ring, option sizes that differed from the dropdown and an unchecked `localStorage` read.
- **Checked:** `tsc`, lint and `check:docs`. **Not checked:** the screen in a browser. The local server had no Amplify backend configured, so every app route answered 500.
