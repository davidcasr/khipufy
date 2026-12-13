# 0006. Answer questions with a model that walks the graph

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

People ask in their own words, in two languages, and may act on the answer. The graph already has exact functions for impact, experts and connections. A vector index over the summaries was prepared in the schema (`node_chunks`), but it only finds similar text.

## Decision

Give the model read-only tools that call the functions the screens use, and let it write the answer from their results. Finding a node by name or by words is one more tool, without embeddings.

- The tools read with the visitor's access, never as `service_role`.
- Cost is reserved in the database before the call and corrected after it.
- The previous answer without a model stays as the fallback.

## Alternatives

- **Vector search over the summaries:** finds what sounds alike, not what breaks. Impact needs to walk connections.
- **Only rules, as before:** free and exact, but it understands few questions and no follow-ups.

## Consequences

- The chat and the screens can't disagree about the facts, only about the words.
- How the tools name their fields matters: a vague field became a wrong sentence in the tests.
- Each question costs money, so a public demo needs limits.
- `node_chunks` and `match_chunks` stay empty until word search falls short.
- The app server uses `service_role` for the first time, only to count questions and cost ([0004](0004-isolate-companies-with-rls.md)).
