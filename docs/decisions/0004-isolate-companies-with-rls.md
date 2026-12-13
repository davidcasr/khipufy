# 0004. Isolate companies with row level security

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

All companies share one database, and the browser session reaches it through the Data API. The graph exposes a company's architecture, so one forgotten filter would be a serious leak. The demo must be readable without an account.

## Decision

Enforce isolation in Postgres. Every table with company data has `workspace_id`, row level security and a read policy based on `private.readable_workspace_ids()`.

- Visitors read only the demo. Members read their workspace and the demo.
- Clients never write to the graph. Only the scanner does, as `service_role`.
- Limits and budgets are columns that clients can't edit.

## Alternatives

- **Filters in the app code:** one missing `where` leaks data, and nothing in the database would stop it.
- **One database per company:** the free plan includes two backends, and every migration would run once per company.

## Consequences

- A new table needs its policy and grants in the same migration. Views must use `security_invoker`, or they skip the policies.
- `service_role` skips the policies: it stays on the server, and its functions are revoked from every other role.
- **The demo is readable by everyone**, so a query for one company must still filter by `workspace_id`, or demo rows will show up in it.
- `npm run test:db` checks access as two users and as a visitor.
