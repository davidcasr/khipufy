# 2026-12-12 · Map, experts and summaries

- **Done:** ecosystem map, expert finder, knowledge risk, summaries with Bedrock, and a local Postgres harness for graph tests (PR #15).
- **Decisions:**
  - Edges inferred by the model have no `repo_id`, so a new scan by rules doesn't delete them.
  - Their confidence is 0.75 at most, so they are never drawn as solid lines.
  - Lambda calls Bedrock with its own IAM role, because Amplify's integration only reaches Amplify's compute.
  - An unknown model price counts high, so the cap stops spending early.
  - Calls between services are listed in the panel and not drawn, because both ends are in the same column of the map.
- **Numbers:** about 15 minutes from creating the branch to opening the PR, plus reading time. 20 graph tests in about 2 s.

## Problems

- **The impact tests expected the wrong result; the function was right.** The owner and the database support a table, they don't depend on it. Fix: the tests now follow `graph_deps`.
- **A test scene reused the demo's scan id,** so summaries landed in another workspace. Fix: only the demo's scans are kept.
- **Table names were cut on the map.** Fix: columns of 30/18/30/22 % instead of four equal ones.
- **The design review found two real defects:** wrong dash patterns for confidence, and `--edge` without a value in the light theme. Both fixed.
