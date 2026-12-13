# 2026-12-13 · App interface

Written after the merge, from the pull request and its commit.

- **Done:** the designed interface in the app and the demo (PR #17): sidebar, search, keyboard shortcuts, and the home, map, ask, impact, features, experts, node, settings, scan progress and first finding screens. No migrations, services or dependencies were added.
- **Decisions:**
  - Ask walks the graph without a model. When it finds no match, it says so and suggests nodes instead of guessing. The Bedrock chat comes later.
  - The demo uses the same screens as a workspace, read-only, so there is one interface to maintain.
  - Evidence links to GitHub only in private workspaces. The demo shows the path.
  - Designed controls without a backend were left out, such as scheduled rescans, correcting connections, and invites and roles.
- **Checked:** lint, build and the 8 access tests. Every demo screen, and the private flow from sign-in to settings, in a browser at 1440 and 375px: no sideways scroll and no console errors.
- **Not checked:** Safari, screen readers, and a real scan started from the new screens. The graph tests were skipped because they need a separate Postgres server; no SQL changed.

## Next

- Start a real scan from the new screens.
- Review the phone menu backdrop in Safari.
- Fix the brand gap, which differs by 2px between the landing and the app.
