# 2026-12-13 · Chat, change plan and product view

- **Done:** the features of week 3, in the branch `feat/week-3`: [chat](../features/ask.md) with Amazon Bedrock over the graph, ordered change plan with a checklist to copy, features explained for product people, and limits for the chat (PR #20). Deployed to preview, not to production.
- **Skill (`aws-amplify`):** the code for a Bedrock integration with the AI SDK (region, credentials and the names that changed in version 7), and a `service_role` client signed with the role of the environment, without keys.
- **Decision:** the model walks the graph with tools instead of searching vectors ([0006](../decisions/0006-answer-questions-with-graph-tools.md)).
- **Checked:** graph tests with the new limits, function tests, lint and build. In a browser at 1440 and 375px: chat, plan, product view and the limit notice, in the dark and light themes between them. A private workspace gets nothing from the demo. Visitor limit: 20 answers, then 429.
- **Checked on preview:** the chat answers in both languages and the pages load without errors at 1440 and 375px. A visitor keeps the same identity between questions.
- **Not checked:** Safari and screen readers.

## Numbers

Prices come from the AWS price list, not from the bill.

| Run | Result |
| --- | --- |
| Chat with Claude Sonnet 4.6, one question | 0.002 to 0.03 USD. First word in 1 to 5 s, 2 to 9 s in total |
| Deploy to preview | 53 s (migrations 8.4 s, build 34 s, deploy 7.7 s) |
| Summaries of the 16 demo repositories with Claude Haiku 4.5, local | 77 s, 0.13 USD |
| The same on preview | 121 s, 0.14 USD. 27 of 30 features have the plain text; the rest show the technical one |

## Problems

- **Nova Lite made up business rules,** such as discounts and stock updates, and sometimes left out fields. Fix: stricter instructions, a tolerant format, and Claude Haiku 4.5 for the demo.
- **The impact of a table said "reads" for a service that also writes.** It kept one link per pair. Fix: it shows every link and its files.
- **The chat misread facts with vague names,** such as `share` or a count of repositories. Fix: longer field names and lists instead of counts.
- **The account that published the demo looked like an expert.** Fix: the seed skips its commits.
- **A question in English got an answer in Spanish** when the interface was in Spanish. Fix: the instructions follow the question.

- **The daily limit could be skipped on Amplify.** A request with a made-up `x-forwarded-for` counted as a new visitor, because Amplify keeps what the browser sends and adds the real address after it. Fix: use `cloudfront-viewer-address`, which CloudFront overwrites. Checked on preview by forging both headers.

## Next

- Seed the production demo again. In preview it is done.
- The demo keeps some technical features from Nova, such as "Grpc Server Start", because a new scan reuses the known names.
- Connect the chat integration to production.

**Tip for the community:** on Amplify Gen 3, identify a visitor with `cloudfront-viewer-address` and remove the port. The first address in `x-forwarded-for` is whatever the client wrote.
