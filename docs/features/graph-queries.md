# Graph queries

The SQL functions and views that answer what a change breaks, who knows a system and which tables are shared. They live in the database, so the workspace and the public demos share the same answers.

## How it works

| Object | Question |
| --- | --- |
| `impact(start_id, max_depth, min_confidence)` | What is affected if this changes? |
| `experts(p_node_id, p_limit)` | Who knows this? |
| `knowledge_risk` (view) | Where does knowledge depend on one person? |
| `shared_tables` (view) | Which tables do two or more repositories touch? |
| `table_access` (view) | Who reads or writes each table, and who skips its owner? |
| `expertise` (view) | How much does each person know about each service? |
| `graph_deps` (view) | Who depends on whom, for every kind of connection? |

All of them respect row level security: each caller sees their own workspaces and the demos. Always filter by `workspace_id`.

## Rules and edge cases

**Impact**

- Confidence multiplies along the path. The walk stops after 6 hops, or when confidence falls below `min_confidence` (0.3 by default). The first hop is never cut.
- When several paths reach a node, the most confident one wins.
- **Direction is not always that of the edge.** A table depends on the service that owns it, so changing the table does not list the owner through `owns`. It appears only if it also reads or writes the table.
- The app asks for 5 hops and labels each result: under 0.60 is "check"; a direct dependent "breaks" if the node is renamed or removed; the rest is "likely".
- **Change plan:** agree with the owner, make the old and the new work together, update direct dependents, check the unsure ones by hand, test the rest and the features, and only then remove the old. Each service names its best contact, and says so when that person has no activity in 180 days.
- The owner in the plan is the service itself, the surest owner of a table, or whoever publishes to a queue.

**Experts**

- Score: commits plus half of the reviews, with a decay of `exp(-days / 180)` since the last activity. Bots don't count.
- The app computes its expert lists from `expertise` and does not call `experts()` yet.
- A person is active with any activity in the last 180 days.
- A repository is known through its service, a feature through the services that implement it, and a domain through its features.
- **Only sure links bring people.** A table is known through the services that reach it with a confidence of 0.60 or more. Before, a shared infrastructure repository with unsure links brought 70+ people to any table.
- **The owner's contact goes first** in the people list of a node, so People, Impact and the chat name the same person to start with.
- Screens count commits, and reviews only when there are some.

**Knowledge risk**

- The *bus factor* is how many people hold half of the score. The *main person* is whoever holds the most score now (score, then commits), the same order as `experts()`, the experts page and the "who to tell" of the chat, so every screen names the same person. It used to be whoever made the most commits ever, who in an old repository has usually left, so most rows read "inactive" next to a recent date.
- `main_last_at` is when the main person last worked on it, and `last_activity` when anyone did. The risk table shows the first. `active_people` counts the people with activity in 180 days.

| Risk | When |
| --- | --- |
| High | Nobody active knows it, or one person holds half of it and is inactive |
| Medium | One active person holds half of it, or only one person is still active |
| Low | Otherwise |

**Shared tables**

- `direct`: a service reaches a table that another one owns. `no_owner`: no service owns it, even if a repository without code creates it. `shared`: none of these.

**Why each link exists**

- A link the rules found shows up to 3 files and lines, what the rule saw there (`SQL UPDATE`, `HTTP call`, `Queue name`) and the first 7 characters of the commit. The `evidence` table stores the rule as `extractor` and the SQL operation in `detail.op`, never the code.
- A link the model made (`implements`) shows the facts it cited that exist in the repository: data the service changes or uses, files and the README. They live in `props.basis` of the edge. Links from scans before 15 Dec have no `basis`, and the app says to scan again. An empty `basis` means no fact backs it, and the app says to check it by hand.

**Three layers at once**

- `getLayers` (`src/lib/layers.ts`) puts one node in the product (features and domains), the system (services and the data they touch) and the people (best experts) for the card under an answer. A table counts as its own data, so other tables of the same services don't show up. Each list shows up to 5 and counts the rest.

**Links that need more than one repository**

Code often names only a variable, such as `BALANCES_API_ADDR`, and another repository gives it a value. `resolve_links` runs inside `apply_scan`, after each scan, and joins both ends:

- **Services and databases by variable:** when the deployment files give the variable one value. If two deployments disagree, nothing is joined.
- **Databases by tables:** a service that only shows its engine, such as `postgresql`, uses the one named database that holds all its tables.
- **Owners:** a table created by a repository without code belongs to the only service that uses it, with a confidence of 0.75. A second service takes that owner away.
- The result does not depend on the order of the scans: each run starts again from what the rules found.

## Key files

- [`create_graph.sql`](../../migrations/20261212123158_create_graph.sql): `impact`, `expertise`, `table_access`, `graph_deps`
- [`add_graph_queries.sql`](../../migrations/20261218090000_add_graph_queries.sql): `experts`, `knowledge_risk`, `shared_tables`
- [`knowledge_risk_main_expert.sql`](../../migrations/20261230090000_knowledge_risk_main_expert.sql): the main person and the risk rule above
- [`resolve_links.sql`](../../migrations/20261228090000_resolve_links.sql): `resolve_links` and the current `apply_scan`
- [`feature_basis.sql`](../../migrations/20261229090000_feature_basis.sql): the current `apply_summaries`, which keeps `basis`
- [`layers.ts`](../../src/lib/layers.ts): one node in the three layers
- [`impact.ts`](../../src/lib/impact.ts), [`plan.ts`](../../src/lib/plan.ts), [`people.ts`](../../src/lib/people.ts), [`graph.ts`](../../src/lib/graph.ts): how the app reads them

## Test it

`npm run test:graph` needs `DATABASE_URL`, pointing to a Postgres 16 server with pgvector whose user can create databases. Without it, the tests are skipped. A disposable `pgvector/pgvector:pg16` container works.
