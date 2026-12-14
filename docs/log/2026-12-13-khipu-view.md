# 2026-12-13 · Khipu view in the map

- **Done:** a second view of the map that draws the company as a [khipu](../features/khipu-view.md): where the risks are, how sure each link is, who to ask and a link to the impact. Merged in PR #27 and deployed to production in 39 s.
- **Checked:** unit tests of the khipu and the database names, lint and build. In Chrome with the demo, at 1440 and 375px, in both themes and languages: no errors, no sideways page scroll, and keyboard.
- **Not checked:** Safari, screen readers, a private workspace, and companies much smaller or larger than the demo.

## Problems

- **The first version read like a table.** Fix: each cord ends at the last thing its system shares, and a headline says the main problem.
- **One database had two rows,** because two services get its name from configuration. Fix: the app [joins them](../features/graph-queries.md) when all their tables are in one named database.
- **The infrastructure repository looked like a user of every table.** It only creates them. Fix: its own knot, which doesn't count as sharing.
- **We said that the main author left.** The graph only knows that they have no activity in 180 days. Fix: the texts say that.

- **The view failed in production with `REQUEST_BLOCKED`,** and only there. The firewall of Amplify blocks a query string over 2048 bytes, and the app sent up to 80 ids in one, about 3100 bytes. The local backend has no firewall. Fix: 40 ids per request, checked on preview. Against the production backend, 2048 bytes pass and 2126 don't.

## Next

- Make `impact()` know the joined databases. It needs a migration.
- Try the view with a small company, a large one and one without risks.

**Tip for the community:** on Amplify Gen 3, a long `.in()` filter works locally and gets a 403 once deployed. Send the ids in parts of 40, and check each new query on preview.
