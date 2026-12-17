# 2026-12-17 · Deploy of the site review and design audit fixes

- **Deployed:** `main` at fa0d2af (PRs #43 to #45) from a clean copy. Preview in 40 s and production in 41 s, each applying one migration, `20261230090000_knowledge_risk_main_expert`. No Lambda changes and no reseed, as the review log said.
- **Checked in preview:** `db lint`, and a query of `knowledge_risk` on both demos. In `demo`, 4 rows are high, 8 medium and 25 low. Every row has the main person's last commit, and the high ones have nobody active.
- **Checked in production:** `db lint`, and `/`, `/es`, the demo home, experts, map and features, and `/developers/accuracy` in a browser, all 200 with no page errors. `/api/demo/es?screen=/map` answers 303 to the map with the language cookie. The risk table shows "Who knows it best", their last commit and the active people.
- **`db lint`:** the same single warning in both environments, `chat_questions` without grants, on purpose.

## Problems

- **The preview site and `/health` answered 403,** which looked like an Amplify or firewall error. The local antivirus (Avast WebShield) was blocking `*.amplify.app` as "URL:FakeShop"; the custom domain was not blocked and preview had no access control. Fix: check the `server` header before debugging, and check the database with `amplifygen3 db query`, which needs Docker running.
