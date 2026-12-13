# 0005. Find connections with rules, and use a model only to describe them

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

People will use the graph to decide whether a change is safe. A wrong connection costs trust. A model can read ambiguous code, but its answers vary between runs, cost money and would require sending it source code.

## Decision

Rules find every system connection, with the file and line as proof. The model only writes summaries and proposes business features and domains, from names, file paths and an excerpt of the README. It never sees source code.

- What the model infers is stored with `method = 'llm'` and a confidence of 0.75 at most, below the 0.80 of a solid line on the map.
- If the model fails, or the budget runs out, the graph from the rules stays.

## Alternatives

- **A model reads the code:** finds more, but without a stable result or reliable proof, and the code would leave the scanner.
- **Rules only:** no product layer, because code rarely names the business feature it implements.

## Consequences

- The same commit gives the same connections, so the rules can be tested.
- Names built at runtime and unusual frameworks can be missed.
- The model tends to answer with the maximum confidence, so for features that number does not yet tell good guesses from bad ones.
