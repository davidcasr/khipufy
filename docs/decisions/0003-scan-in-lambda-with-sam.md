# 0003. Scan repositories in Lambda, deployed with SAM

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

A scan downloads a whole repository and up to 3,000 commits. Amplify Gen 3 runs the app's pages and API routes in one compute function with a monthly allowance, and pauses the app when it runs out. Gen 3 has no functions for long jobs.

## Decision

Run scans in our own Lambda functions, defined in `functions/template.yaml` and deployed with SAM. Each repository gets its own execution, started asynchronously.

## Alternatives

- **A Next.js API route:** spends the app's allowance, and its time limit is not documented.
- **One execution for all repositories:** a slow or broken repository would hold up the rest, and the limit is 15 minutes.

## Consequences

- A heavy scan can't pause the app.
- There are two deployments, in order: the app first, because it applies the migrations, then the functions.
- Each environment needs its own stack and its own `SCAN_API_URL`.
- The functions connect to the backend as `service_role` with their IAM role, so there are no keys to keep. That role bypasses row level security: check ownership before using it.
- The Bedrock integration of Amplify only reaches Amplify's compute, so the scanner calls Bedrock with its own role.
