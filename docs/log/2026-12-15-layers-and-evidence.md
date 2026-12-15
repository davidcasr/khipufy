# 2026-12-15 · Three layers in one answer, and the evidence behind each link

- **Done:** an answer, from the chat or from the graph alone, ends with a card that shows the node it is about in the product, the system and the people: features and domain, services and data, and who knows it. It is the "who knows payments?" answer in one place.
- **Done:** every file and line behind a link now says what the rule saw there (`SQL UPDATE`, `HTTP call`, `Queue name`) and the commit. The model reads the same in its tools, so it can quote it.
- **Done:** the links the model makes between a service and a feature keep the facts it cited that exist (`props.basis`), and the feature page and the map show them next to the confidence. New migration `20261229090000_feature_basis.sql`.
- **Checked:** `npm run test:graph` (31 passed, one new) on a local Postgres 16 with pgvector, `npm run test:unit`, `node --test functions/test/summaries.test.mjs` (11 passed, one new), lint, types and `next build`. The card rendered alone in English and Spanish, dark and light, at 1440 and 375px, without sideways scroll. **Not checked:** the screens against a running backend, and `test:db` and the API tests, which need `aws amplifygen3 local run`.

## Next

- Deploy, then rescan the demo with summaries on (`seed-demo.mjs` with `BEDROCK_MODEL_ID`) so its features get their `basis`. Until then the demo says to scan again.
