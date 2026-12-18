# Impact screen

The screen where someone picks what they will change and sees what breaks, who to tell and the plan. This doc covers how the change is picked; the walk over the graph is in [graph-queries.md](graph-queries.md).

## How it works

1. A search field lists the nodes a change can start from: services, tables, queues, repos without a service, databases and externals. It matches the name or the repo, ranks names that start with the text first and then the most connected, and shows up to 40.
2. The kind of change is three radios drawn as one control: rename (the default), remove, or change how it works.
3. The form is a plain GET, so the address can be shared: `?node=<id>&change=<kind>&q=<text>`.
4. Before the first analysis, the screen suggests the five most connected nodes and, in this browser, the last five analyses with their risk.

## Rules and edge cases

- **Works without JavaScript.** Only the typed text (`q`) arrives then. The server takes the node with that exact name, else the most connected one whose name contains it. Nothing found shows a message instead of the suggestions.
- `node` wins over `q` when both arrive.
- **Connections** are the edges that touch a node, in either direction.
- **Recent analyses stay in the browser** (`localStorage`, one list per workspace or demo). Nothing about them reaches the server, and another browser does not see them.
- Keyboard: `/` focuses the search from anywhere on the page, arrows move, Enter picks a row and a second Enter submits, Esc closes the list.
- **The result opens with one sentence:** the risk and its main cause. The cause is the systems that reach the node without its owner's API, else the systems that nobody active knows.
- **The cord drawing needs at least 3 systems.** With fewer, the list says the same. Counters at zero are hidden, except what breaks.
- **An inactive contact** shows the date of their last commit, not a count of days.
- **The top bar has the same search as "Go to…"** (Ctrl K, or ⌘K on a Mac). Picking a row opens that node, a table or service on its page and a feature in Features. Without JavaScript it falls back to Ask.

## Key files

- [`impact.tsx`](../../src/components/app/screens/impact.tsx): the form, how `q` is resolved and the suggestions
- [`node-search.tsx`](../../src/components/app/node-search.tsx): the search field
- [`recent-impacts.tsx`](../../src/components/app/recent-impacts.tsx): the recent analyses

## Test it

`aws amplifygen3 local run` (needs Docker), then open `/app/demo/impact`. Without JavaScript, `/app/demo/impact?q=order` should resolve a node.
