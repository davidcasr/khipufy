# Summaries and business features

After a scan, a Bedrock model describes the service in English and Spanish and proposes the business features it implements. This fills the product layer of the graph.

## How it works

1. The scan is already saved. From here on, a failure leaves the graph of the rules untouched.
2. `model_budget_left` says how much can still be spent. At zero, nothing runs.
3. The first call sends facts about the repository and receives its summary and up to 5 features, each with the facts that show it. The code drops the technical ones, joins repeated names and computes the confidence. `apply_summaries` stores them.
4. The second call rewrites the summary of those features, using every service that implements each one and its connections. It also writes the same in plain words, plus up to 4 business rules, for the product view, and a Spanish name for the feature (`es_name`) that the app shows in Spanish. Features scanned before it keep their English name until the next scan. `apply_feature_summaries` stores it.

The model receives names of tables, services and queues, up to 200 file paths and 4,000 characters of the README. It never receives source code ([decision 0005](../decisions/0005-find-connections-with-rules.md)).

## Settings

| Variable of `scan-repo` | Purpose |
| --- | --- |
| `BEDROCK_MODEL_ID` | Inference profile, such as `us.anthropic.claude-haiku-4-5-20251001-v1:0`, the one in use. Empty turns summaries off |
| `BEDROCK_GLOBAL_BUDGET_USD` | Monthly cap for the whole app. Default: 30 |
| `BEDROCK_PRICE_INPUT`, `BEDROCK_PRICE_OUTPUT` | USD per million tokens, for models other than Nova and Claude Haiku 4.5. Not in `template.yaml` yet |

Each workspace also has its own monthly cap, 5 USD by default. The lower remaining amount wins.

## Rules and edge cases

- **Unknown prices count high** (15 and 75 USD per million tokens), so the cap stops spending early instead of late.
- **Confidence comes from the facts, not from the model** ([decision 0007](../decisions/0007-compute-feature-confidence-from-facts.md)). Only facts that exist in the scan count, and the best kind wins: data the service changes 0.70, data it reads or systems it uses 0.60, a file 0.55, the README 0.45, nothing 0.35. A second kind adds 0.05. The maximum is 0.75, so the map never draws a feature as a solid line.
- **The confidence of a feature** is that of the service that shows it best, and it can go down after a scan.
- **The facts behind it are kept.** Up to 4 facts that counted, with their kind (`changes`, `uses`, `file`, `readme`), go to `props.basis` of the `implements` edge, so the app shows why the model linked them. Older scans have none until the repository is scanned again with summaries on.
- **Names that mean the same are one:** "Orders", "Order Processing" and "Order Management" join the first one known, for features and domains. Synonyms, such as "Purchase", stay apart.
- **A repository without code has a summary but no features:** it can create tables or deploy services, not implement them.
- **Technical features are dropped:** the ones the model marks, and a short list of names such as "Prometheus".
- **Model connections have no `repo_id`**, so a new scan by rules doesn't delete them. The next summary of that service replaces them.
- **A feature that no service implements** is deleted, and so is a domain left without features.
- **An incomplete plain text or rule is dropped.** The product view then shows the technical summary, or says that no rule was found.
- **The model matters for business rules.** With the same facts, Nova Lite made some up, such as stock updates and discounts. Claude Haiku 4.5 left them out, at about 0.13 USD for the 16 demo repositories.
- **Results vary** between runs, even at temperature 0.

## Key files

- [`summaries/index.mjs`](../../functions/src/summaries/index.mjs): facts, instructions and answer format
- [`summaries/features.mjs`](../../functions/src/summaries/features.mjs): names, technical features and confidence
- [`summaries/model.mjs`](../../functions/src/summaries/model.mjs): model, prices and cost
- [`summaries/store.mjs`](../../functions/src/summaries/store.mjs): reads and writes
- [`add_graph_queries.sql`](../../migrations/20261218090000_add_graph_queries.sql): storage and budget functions

## Test it

`npm --prefix functions test` uses a fake model and spends nothing. Running the local scan API with `BEDROCK_MODEL_ID` set does spend money on Bedrock.
