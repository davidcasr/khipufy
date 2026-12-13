# 2026-12-12 · Bootstrap on Amplify Gen 3

- **Done:** project created with Next.js and Amplify Gen 3, a minimal page in two languages, and the first preview deploy (PR #3).
- **Skill (`aws-amplify`):**
  - Told Gen 3 from Gen 2, and set the order: `create-next-app` first, then `aws amplifygen3 local init --type fullstack`, because `create-next-app` rejects a folder that `local init` already changed.
  - Recommended `aws amplifygen3 local run` for everything, because the backend only trusts the dev server that command starts.
  - Asked to check that no app had the same name before deploying, and to deploy to preview by default.
- **Decision:** Amplify Gen 3 ([0001](../decisions/0001-build-on-amplify-gen-3.md)).
- **Decision:** Next.js went from 16.2.12 to 16.5.1 before the first deploy. `npm audit` reported critical vulnerabilities up to 16.4.4, with no fix in the 16.2 line.
- **Numbers:** first deploy in 53 s (build 20 s, deploy 8.8 s).

## Problems

- **The AWS CLI failed with `CERTIFICATE_VERIFY_FAILED` on Windows.** The antivirus inspects HTTPS with its own root certificate. Fix: point `ca_bundle` to that certificate, without turning verification off.
- **The deploy answered "not authorized".** It looked like missing permissions, but the CLI was using the `default` profile, which belonged to another account. Fix: a `khipufy` profile with `aws login`.
- **Everything failed in `us-east-1`.** In the new AWS experience, AWS assigns the Region by country. Fix: use `us-east-2`.

**Tip for the community:** before the first deploy, confirm the account with `aws sts get-caller-identity` and the Region in AWS Settings.
