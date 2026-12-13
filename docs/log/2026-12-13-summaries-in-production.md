# 2026-12-13 · Summaries in preview and production

- **Done:** map, experts and summaries with Amazon Nova Lite in preview and production, with both demos seeded again. Two fixes in PR #16.
- **Skill (`aws-amplify`):** `deploy` applies pending migrations, and `db lint` checks security against the deployed database. No errors in either environment.
- **Decision:** ship without tuning the instructions for Nova, even though the demo shows some technical features.
- **Checked:** a real repository of 596 files scanned from the preview interface. Graph saved in 3.9 s, 8.5 s in total with summaries, 184 MB of memory at most. The Lambda role calls Bedrock without keys.
- **Not checked:** a scan with summaries from the production Lambda. The same code was tested in preview.

## Numbers

Costs use the prices in the code, not the bill.

| Run | Time | Tokens in / out | Cost (USD) |
| --- | --- | --- | --- |
| 16 demo repositories, local | 54 s | 30,912 / 5,426 | 0.0032 |
| 16 demo repositories, preview | 86 s | 31,460 / 6,182 | 0.0034 |
| 16 demo repositories, production | 93 s | 31,226 / 6,300 | 0.0034 |
| One repository of 596 files, preview | 8.5 s | not recorded | 0.00045 |

Deploys: 43 s to preview and 58 s to production. Production database: 2.38 BCU-hours in the month.

## Problems

- **CloudFormation rejected the change set** with `S3 error: Access Denied`, and then `The security token included in the request is invalid`, while direct calls worked. The `aws login` session was old. Fix: sign in again.
- **The graph tests did not start on Windows.** `new URL().pathname` gave `C:\C:\...`. Fix: `fileURLToPath`.
- **Seeding failed with `AWS_PROFILE`.** The AI SDK doesn't read AWS profiles. Fix: `seed-demo.mjs` passes it the credentials.
- **The antivirus blocked the preview site with a 403,** which looked like an Amplify error. It stopped later without changes on our side.
- **One 500 on the local map,** caused by a 502 from the local gateway. It did not happen again in 48 loads.

**Tip for the community:** if CloudFormation answers `Access Denied` or `security token is invalid` and direct calls work, renew `aws login` before touching permissions.

## Next

- Nova gives every feature a confidence of 0.75, so the number doesn't distinguish anything.
- Merge near-duplicate domains, such as "Orders" and "Order Processing".
- The commit that published the demo makes everything look active on December 12, and its account appears as an expert.
