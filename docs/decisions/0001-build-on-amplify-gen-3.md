# 0001. Build on AWS Amplify Gen 3

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

Khipufy enters the AWS "Amplify Your Ideas" hackathon, which asks for an app built with the new Amplify. The app needs a Next.js frontend, sign-in and a database that can hold a graph. There is no path to migrate from Gen 2 to Gen 3.

## Decision

Build on Amplify Gen 3: managed Postgres, its Data API, Better Auth and SQL migrations, configured in `amplify.jsonc`.

## Alternatives

- **Amplify Gen 2** (AppSync, DynamoDB, Cognito, CDK): not what the hackathon asks for, and walking a graph in DynamoDB takes many round trips.

## Consequences

- Schema, access rules and limits live in SQL, next to the data.
- Gen 3 has no backend functions of its own, so long work needs another home ([0003](0003-scan-in-lambda-with-sam.md)).
- The free plan pauses the app when its monthly compute runs out, and builds count too. Deploy rarely and keep heavy work out of the app.
- Gen 3 is new: look up its syntax in the `aws-amplify` skill, never from memory.
