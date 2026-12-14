# 2026-12-14 · Scan quality, second demo and MCP

- **Done:** accuracy measured on five public systems, new rules, links that need several repositories, feature confidence from facts, a second demo (River Bank, only for preview) and an [MCP server](../features/mcp-server.md) over the demos.
- **Skill (`aws-amplify`):** `local migration apply` adds a migration to the running local stack without a reset.
- **Decision:** the code computes the confidence of a feature, not the model ([0007](../decisions/0007-compute-feature-confidence-from-facts.md)).
- **Checked:** unit, graph, access, scanner and MCP tests on the local stack. Both demos scanned locally, and the bank's screens at 1440 and 375 px in both themes.
- **In preview:** the app deployed in 43 s with three migrations, and both demos seeded with Claude Haiku 4.5. The store has 21 features in 5 domains and the bank 9 in 4, with confidences from 0.35 to 0.75 and no technical feature.
- **Scanned from the preview interface:** two small repositories at once, without errors. Graph saved in 3.0 and 5.1 s, 6.6 and 9.8 s with summaries, 177 MB of memory at most and 0.014 USD for both.
- **In production:** app deployed in 43 s with three migrations, after a copy of the database, and both Lambda functions. The demo was seeded again with Claude Haiku 4.5 in 139 s, for 0.13 USD: from 34 features in 17 domains to 21 in 5, none of them technical.
- **Scanned from the production interface:** five private repositories at once, up to 302 files each. All five graphs saved, in 2.0 to 10.3 s, 22 s at most with summaries, 216 MB of memory and 0.08 USD in all. One summary failed, see below.
- **Not checked:** the two fixes that came out of that scan, once deployed.
- **Numbers:** [first run and now](../features/scan-accuracy.md). The worst first run was River Bank, with 11% of precision. Seeding cost 0.13 USD for the store and 0.07 for the bank; with two rounds, 0.43 in all.
- **Decision:** production keeps one demo. The seed script creates River Bank, not a migration, and the app only lists the demos that exist.

## Problems

- **River Bank looked disconnected.** Its services read every address from variables set in another repository. Fix: read the deployment files and join both ends in SQL.
- **The graph changed with the order of the scans.** Joining two nodes lost what the rules had found. Fix: each edge remembers its original end, and every scan starts from there.
- **One commit without an author name broke a whole scan.** Fix: "Unknown author".
- **The bank showed every access as "direct", with no API to skip.** A repository with only SQL counted as the owner. Fix: only a service can be an owner that others skip.
- **Repositories without code "implemented" features,** such as authentication in a repository of deployment files. The fake model of the tests did not show it, the real one did. Fix: only a service implements features.
- **`sam deploy` failed with `S3 error: Access Denied`,** as on December 13. The session was from the day before: a first `aws login` had not renewed it, and the date inside the cached `idToken` showed it. Fix: `aws login --profile khipufy`, and check that date.
- **The documented MCP address did not work in production.** `khipufy.com` redirects to `www` and the client refuses it. Preview has no redirect, so it did not show. Fix: document the address with `www`.
- **The summary of the largest repository failed in production with `REQUEST_BLOCKED`.** It read the names of more than 70 tables in one request, over the 2048 bytes that the firewall of Amplify accepts, the same limit as in the [khipu view](2026-12-13-khipu-view.md). The graph was safe. Fix: 40 ids per request, with a test.
- **Unseen code showed wrong services again:** an address set by the hosting platform, an email sender and a logo, and known platforms taken for services of the company. Fix: new rules, and variables that leave out the name of the company now find its repository. The accuracy of the five labeled systems did not change.

## Next

- Deploy the fixes of the production scan and scan the repository with the failed summary again.
- Access tokens, so the MCP server can serve private workspaces.
