# 0007. Compute the confidence of a feature from facts

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

The model gave almost every feature the maximum confidence, so the number told nobody which ones to doubt. It also proposed technical features, such as "Prometheus Bridge", and repeated domains under similar names.

## Decision

The model says what it saw, and the code decides how sure that makes us. With each feature, the model names the tables, queues, services or files that show it, and says whether it is business or technical.

- The code keeps only the facts that exist in the scan and computes the confidence from them. Data that the service changes counts most, and the name of a file counts little.
- Technical features are dropped, with a short list of unmistakable names as a second check.
- Names that differ only in words such as "management" or in the plural are one feature, or one domain.

[Decision 0005](0005-find-connections-with-rules.md) still holds: 0.75 at most, and no source code for the model.

## Alternatives

- **Ask the model for a better number:** its instructions already described the scale, and it kept answering with the maximum.
- **Compare names with embeddings:** it would also join synonyms, but it adds a model call and can join two different features.

## Consequences

- The same facts always give the same confidence, and the rules can be tested without a model.
- A feature can become less sure after a scan, when the code behind it goes away.
- Synonyms, such as "Checkout" and "Purchase", stay as two.
- The confidence says how much the code supports the feature, not how good its name is.
