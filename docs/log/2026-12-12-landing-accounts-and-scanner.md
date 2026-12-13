# 2026-12-12 · Landing, accounts and scanner

- **Done:** graph schema with access rules, landing with waitlist, sign-up, public demo, rule-based scanner and its API in Lambda (PRs #4 to #8). The 16 demo repositories were published in the `khipufy-demo` organization.
- **Skill (`aws-amplify`):** migration format, grants and row level security, the `backend.auth` block, and signed requests with `amplifygen3:Connect` to act as `service_role` without keys.
- **Decisions:** [0002](../decisions/0002-store-the-graph-in-postgres.md), [0003](../decisions/0003-scan-in-lambda-with-sam.md), [0004](../decisions/0004-isolate-companies-with-rls.md) and [0005](../decisions/0005-find-connections-with-rules.md).
- **Checked:** first scan with a real GitHub token. Three repositories in parallel, 1.3 to 4 s each, 159 MB of memory at most. The graph matched the local scan.
- **Numbers:** three preview deploys of 32 to 43 s. Seeding the 16 repositories took 20 s. Mobile Lighthouse for the landing: performance 0.63 to 0.64, accessibility 0.96, best practices and SEO 1.

## Problems

- **`local db lint` reported 7 foreign keys without an index.** Fix: a new migration.
- **The second verification email ended on the backend's page.** `callbackURL` was missing at sign-in.
- **The first scanner rules found things that were not there:** `https` as a table (text inside an `INSERT`), telemetry as a service, and `generate_series`. Fix: stricter rules, with tests.
- **A test failed after seeding the demo.** It did not filter by workspace, and every user can read the demo.
- **A deploy failed with `MIGRATION_FAILED` by checksum.** Git for Windows had changed LF to CRLF in migrations that were already applied. Fix: `.gitattributes`.
- **PRs #5 to #7 were merged into their base branches, not into `main`.** Fix: one more PR to bring everything to `main`.

## Next

- One database appears as two nodes (`postgresql` and `astronomy_db`), because `accounting` gets the name from configuration.
- Repeat Lighthouse on a computer with a GPU. The low performance score may come from CPU rendering.
