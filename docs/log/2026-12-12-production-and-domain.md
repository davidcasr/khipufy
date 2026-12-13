# 2026-12-12 · Production and the khipufy.com domain

- **Done:** first production deploy, `www.khipufy.com` with its certificate, a separate scanner stack for production, the demo seeded there, and the design system review (PR #11).
- **Skill (`aws-amplify`):** a domain needs an environment that is already deployed, so production went first. Variables belong to one environment. The `www` domain must be active before the root domain redirects to it.
- **Decisions:**
  - `www.khipufy.com` serves the app, and `khipufy.com` redirects to it with a 301.
  - DNS stays in manual mode: delegating the name servers put the email records at risk.
  - Deploy from a clean copy of `main` (`git archive origin/main`), because `deploy` uploads the folder as it is and the branch can change in the meantime.
  - `SCAN_API_URL` is never copied between environments: each scanner writes to its own backend.
- **Checked:** a new account connected GitHub and scanned 5 repositories without errors, 1.5 to 3.2 s each. The graph had 41 nodes and 49 edges.
- **Numbers:** first production deploy in 58 s (migrations 22 s, build 24 s, deploy 9.3 s).

## Problems

- **Adding the root domain replaced the validation CNAME of `www`.** The site kept working, but the certificate might not have renewed. Fix: create the record again.
- **HTTPS failed on `khipufy.com`.** The registrar's URL redirect record published its own IP next to Amplify's. Fix: delete that record.
- **The production demo answered 200 but was empty,** because the database was new. Fix: seed it. A 200 does not prove that a page has data.

**Tip for the community:** keep the validation CNAMEs forever, because they renew the certificate. Check DNS against the provider's own name server, not only in its panel.

## Next

- Check by hand that the graph of the 5 repositories is correct. The logs only prove that the scans finished.
- Review the bill: there are now two environments and two Lambda stacks.
