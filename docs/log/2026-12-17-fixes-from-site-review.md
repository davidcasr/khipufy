# 2026-12-17 · Fixes from the review of khipufy.com

- **Done:** the fixes for "what doesn't work" in the review of the live site and demo.
  - **People layer:** one rule for "who knows it best", the person with the highest current expertise score, the same as the Experts page and the chat. The `knowledge_risk` view now gives that person's own last commit (`main_last_at`) and how many people are still active (`active_people`), so a row no longer says "inactive" next to a recent date. Migration [`20261230090000_knowledge_risk_main_expert.sql`](../../migrations/20261230090000_knowledge_risk_main_expert.sql).
  - **Risk:** high only when nobody active knows it, or one person holds it and that person is gone; medium for one person or one active person. Wording says "knows it best" instead of "main author".
  - **Features:** the page opens on the feature with the highest confidence, "1 service" in singular, and the list title says "Data and outside services".
  - **Landing:** the five "How it works" visuals, the hero ranking and the Slack card tell the demo's story (legacy-backoffice writing `accounting.order`, Ramiro V., Lucia F.). "Stay current" no longer animates something that isn't built. Opaque header, labels on the layer planes (hidden under 600px).
  - **Demo in Spanish:** links from `/es` go through `/api/demo/es`, which sets the language cookie and redirects to the demo.
  - **Map:** opens in the Khipu view; connections are at `?view=links`.
  - **Accuracy:** a sixth system, AspnetRun eShop (.NET), measured once and blind, with no rule changes: 0% precision, 0% recall. Shown on the accuracy page as "held out".
- **Checked:** graph tests (32 pass, one new for the main person), unit tests, lint, `check:docs`, `next build`. The landing in `/es` with Playwright. `/api/demo/es?screen=/map` returns 303 with the cookie, and an outside URL as screen falls back to the demo home.
- **Not checked:** the app pages against a running backend. The migration is not deployed.

## Next

- Deploy the migration and the app (owner's go-ahead). The demo data needs no reseed.
- Teach the scanner EF Core `DbSet`, `AddGrpcClient` and MassTransit, then measure a different held-out system.
- A real finding from a system the owner didn't write.
