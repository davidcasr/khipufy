# 2026-12-17 · Search to pick what changes on the impact screen

- **Done:** the impact screen picks its node with a search field instead of a long native list: it matches the name or the repo, groups results by kind, shows how many links each node has and works with the keyboard. The kind of change is the shared segmented control. Before the first analysis, the screen suggests the most connected nodes and the recent analyses of this browser. See [impact-screen.md](../features/impact-screen.md).
- **Decision:** recent analyses live in `localStorage`, not in Postgres, to avoid a new table and RLS for a convenience list.
- **Fixed before the PR:** the first draft redefined `.segmented`, which would have restyled the experts, map and features screens. The `design-system-guardian` review also caught a missing focus ring, option sizes that differed from the dropdown and an unchecked `localStorage` read.
- **Checked:** `tsc`, lint and `check:docs`. With `aws amplifygen3 local run` and Chromium, at 1440 and 375px in dark and light: the field measures 40px with a 2px focus ring, the segmented control 36px (46px at 375px, where "Change how it works" takes two lines), list options 36px, and the list is not clipped by the card. Picking `accounting.order` by keyboard and submitting gives high risk, and it then shows under recent analyses. No horizontal scroll and no console errors.

- **Deployed:** to production from `fix/impact-form-phone` (main with #50 and #51, before #51 was merged), deployment `ydy0i78xm3`: 37s, no new migrations, `/health` and the site answer 200. `/app/demo/impact` answers 200 with the search and the suggestions; `?q=order` resolves to a high risk node and `?q=zzzz` shows the not-found message.

## Problems

- **The page scrolled 6px sideways at 375px.** The form's grid items and its fieldset kept the width of their content. Fix: `min-width: 0` on them and 16px of padding on phones.
- **"Change how it works" hid past the edge at 375px, and long names wrapped in the suggestions.** Fix: on phones the three kinds share the width and may take two lines; suggestion rows stay on one line with an ellipsis.
