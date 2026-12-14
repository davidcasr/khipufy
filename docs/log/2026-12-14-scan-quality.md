# 2026-12-14 · Scan quality, second demo and MCP

- **Done:** accuracy measured on five public systems, new rules, links that need several repositories, feature confidence from facts, a second demo (River Bank, only for preview) and an [MCP server](../features/mcp-server.md) over the demos.
- **Skill (`aws-amplify`):** `local migration apply` adds a migration to the running local stack without a reset.
- **Decision:** the code computes the confidence of a feature, not the model ([0007](../decisions/0007-compute-feature-confidence-from-facts.md)).
- **Checked:** unit, graph, access, scanner and MCP tests on the local stack. Both demos scanned locally, and the bank's screens at 1440 and 375 px in both themes.
- **Not checked:** the new summary instructions against a real model, the deploy, and a scan from the production interface.
- **Numbers:** [first run and now](../features/scan-accuracy.md). The worst first run was River Bank, with 11% of precision.
- **Decision:** production keeps one demo. The seed script creates River Bank, not a migration, and the app only lists the demos that exist.

## Problems

- **River Bank looked disconnected.** Its services read every address from variables set in another repository. Fix: read the deployment files and join both ends in SQL.
- **The graph changed with the order of the scans.** Joining two nodes lost what the rules had found. Fix: each edge remembers its original end, and every scan starts from there.
- **One commit without an author name broke a whole scan.** Fix: "Unknown author".
- **The bank showed every access as "direct", with no API to skip.** A repository with only SQL counted as the owner. Fix: only a service can be an owner that others skip.

## Next

- Validate the summaries with Claude Haiku 4.5, seed both demos and scan a repository from the production interface.
- Access tokens, so the MCP server can serve private workspaces.
