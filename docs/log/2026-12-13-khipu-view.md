# 2026-12-13 · Khipu view in the map

- **Done:** a second view of the map that draws the company as a [khipu](../features/khipu-view.md): where the risks are, how sure each link is, who to ask and a link to the impact. Branch `feat/khipu-view`, not deployed.
- **Checked:** unit tests of the khipu and the database names, lint and build. In Chrome with the demo, at 1440 and 375px, in both themes and languages: no errors, no sideways page scroll, and keyboard.
- **Not checked:** Safari, screen readers, a private workspace, and companies much smaller or larger than the demo.

## Problems

- **The first version read like a table.** Fix: each cord ends at the last thing its system shares, and a headline says the main problem.
- **One database had two rows,** because two services get its name from configuration. Fix: the app [joins them](../features/graph-queries.md) when all their tables are in one named database.
- **The infrastructure repository looked like a user of every table.** It only creates them. Fix: its own knot, which doesn't count as sharing.
- **We said that the main author left.** The graph only knows that they have no activity in 180 days. Fix: the texts say that.

## Next

- Make `impact()` know the joined databases. It needs a migration.
- Try the view with a small company, a large one and one without risks.
