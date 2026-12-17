# 2026-12-16 · Deploy of the three layers, the theme button and the landing cards

- **Deployed:** `main` at 73e26b2 (PRs #38 to #41) from a clean copy. Preview in 33 s and production in 48 s, each applying one migration, `20261229090000_feature_basis`.
- **Deployed:** both Lambda stacks, because the summaries code changed. 64 s each, with the same parameters and the same API addresses, so `SCAN_API_URL` stays.
- **Seeded again:** the production demo with Claude Haiku 4.5 and `RESET_FEATURES=1`, in 113 s. It has 21 features in 5 domains, as before, and 27 links between a service and a feature now keep their `basis`, with confidences from 0.35 to 0.75. The feature page shows what each link is based on and no longer asks to scan again.
- **Checked:** `db lint` in both environments, with one warning: `chat_questions` has no grants, on purpose, because no client reads it. In a browser, the landing, the demo and `/product/impact` in preview, and the landing, the demo and its features in production, all 200. Both Lambda addresses answer.
- **Not checked:** the cost of the seeding, because the script doesn't print it (0.13 USD last time), and a scan from the interface with the new Lambda.

## Problems

- **`sam deploy` failed with `S3 error: Access Denied`,** for the third time, while `amplifygen3 deploy` and direct calls worked. Fix: `aws login --profile khipufy`, then deploy again.

## Next

- Scan one repository from the production interface and check that its features get their `basis`.
- Try the theme button in production: click, reload and check that the theme stays.
