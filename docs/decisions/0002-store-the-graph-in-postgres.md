# 0002. Store the graph in Postgres

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

The main question, "what breaks if I change this, and who should I tell?", walks a graph of systems, features and people. The data belongs to separate companies and needs vector search for the planned chat. Amplify Gen 3 already includes Postgres ([0001](0001-build-on-amplify-gen-3.md)).

## Decision

Keep every node in `nodes` and every connection in `edges`, walk them with recursive queries and use pgvector for embeddings.

- Kinds are `check` constraints, not enums, so adding one is a small migration.
- Nodes have stable natural keys, such as `table:accounting.order`, so a rescan updates instead of duplicating.
- Foreign keys include `workspace_id`: an edge can't join two companies.
- Evidence keeps path, lines and commit. Source code is never stored.

## Alternatives

- **A graph database:** one more service to pay for, secure and keep in sync, for walks of 6 hops at most.
- **One table per kind of node:** impact would need a join for each pair of kinds, and every new kind would change the queries.

## Consequences

- Row level security covers the graph like any other table ([0004](0004-isolate-companies-with-rls.md)).
- Direction differs per edge kind: use the `graph_deps` view to know who depends on whom.
- Very deep walks would be slow. `impact()` stops at 6 hops and at a minimum confidence.
