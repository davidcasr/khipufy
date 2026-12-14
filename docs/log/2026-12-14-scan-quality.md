# 2026-12-14 · Scan quality, second demo and MCP

- **Done:** accuracy measured on five public systems, new rules, links that need several repositories, feature confidence from facts, a second demo (River Bank, only for preview) and an [MCP server](../features/mcp-server.md) over the demos.
- **Skill (`aws-amplify`):** `local migration apply` adds a migration to the running local stack without a reset.
- **Decision:** the code computes the confidence of a feature, not the model ([0007](../decisions/0007-compute-feature-confidence-from-facts.md)).
- **Checked:** unit, graph, access, scanner and MCP tests on the local stack. Both demos scanned locally, and the bank's screens at 1440 and 375 px in both themes.
- **In preview:** the app deployed in 43 s with three migrations, and both demos seeded with Claude Haiku 4.5. The store has 21 features in 5 domains and the bank 9 in 4, with confidences from 0.35 to 0.75 and no technical feature.
- **Not checked:** a scan with the new Lambda code, deployed to preview, and a scan from the production interface.
- **Numbers:** [first run and now](../features/scan-accuracy.md). The worst first run was River Bank, with 11% of precision. Seeding cost 0.13 USD for the store and 0.07 for the bank; with two rounds, 0.43 in all.
- **Decision:** production keeps one demo. The seed script creates River Bank, not a migration, and the app only lists the demos that exist.

## Problems

- **River Bank looked disconnected.** Its services read every address from variables set in another repository. Fix: read the deployment files and join both ends in SQL.
- **The graph changed with the order of the scans.** Joining two nodes lost what the rules had found. Fix: each edge remembers its original end, and every scan starts from there.
- **One commit without an author name broke a whole scan.** Fix: "Unknown author".
- **The bank showed every access as "direct", with no API to skip.** A repository with only SQL counted as the owner. Fix: only a service can be an owner that others skip.
- **Repositories without code "implemented" features,** such as authentication in a repository of deployment files. The fake model of the tests did not show it, the real one did. Fix: only a service implements features.
- **`sam deploy` failed with `S3 error: Access Denied`,** as on December 13. The session was from the day before: a first `aws login` had not renewed it, and the date inside the cached `idToken` showed it. Fix: `aws login --profile khipufy`, and check that date.

## Next

- Scan a repository from the preview interface, deploy to production and scan a repository from the production interface.
- Access tokens, so the MCP server can serve private workspaces.
