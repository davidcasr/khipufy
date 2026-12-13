# Khipufy

> Khipufy reads a company's GitHub repositories and builds one graph that links services, database tables and business features to the people who know them. It works from source code and git history alone: no agents, no instrumentation.

- **Live app:** https://khipufy.com (Spanish: https://khipufy.com/es)
- **Live demo, no sign-up:** https://khipufy.com/app/demo
- **Built for:** the AWS "Amplify Your Ideas" hackathon, category `#commercial-potential`
- **Stack:** AWS Amplify Gen 3, Next.js 16, Postgres with pgvector, AWS Lambda
- **License:** [AGPL-3.0](LICENSE)

## Contents

- [The problem](#the-problem)
- [What Khipufy does](#what-khipufy-does)
- [Project status](#project-status)
- [Example: the live demo](#example-the-live-demo)
- [How it works](#how-it-works)
- [The graph model](#the-graph-model)
- [Architecture](#architecture)
- [Security and privacy](#security-and-privacy)
- [Run it locally](#run-it-locally)
- [Deploy](#deploy)
- [Repository map](#repository-map)
- [Conventions](#conventions)
- [Glossary](#glossary)

## The problem

Software companies with many repositories and legacy systems share three problems:

1. **Nobody knows the whole product.** Features pile up, and no one can say what each one does or how it works.
2. **Nobody has the architecture map.** Microservices, old monoliths and direct database access are spread over dozens of repositories.
3. **Knowledge lives in one person.** To understand anything, you have to find that person and interrupt them.

Khipufy is built to answer one question across all of it: *what breaks if I change this, and who should I tell?*

## What Khipufy does

Khipufy joins three layers in one graph:

| Layer | What it holds | Where it comes from |
| --- | --- | --- |
| System | Repos, services, databases, tables, queues, external APIs | Source code and configuration |
| People | Who wrote and reviewed each service, and how recently | Commits and pull request reviews |
| Product | Business features and domains | Model-generated summaries |

It is for developers about to change shared code, technical leads mapping a system, and anyone joining a company with a large codebase.

Two design choices set it apart:

- **Shared tables are first-class.** Khipufy detects when several repositories read or write the same table, including a legacy monolith that skips the owner's API. Tools that only follow HTTP or gRPC calls miss that coupling.
- **Every connection keeps its proof.** What the scanner finds in the code is stored with a confidence score and the file, line and commit it came from.

The name comes from the *khipu*, the Inca record made of cords and knots, plus the suffix *-ify*.

## Project status

Khipufy is an MVP in active development. This table separates what runs today from what is planned.

| Capability | Status |
| --- | --- |
| Landing page and waitlist in English and Spanish | Available |
| Sign-up with email verification, sign-in and password reset | Available |
| GitHub connection with a read-only fine-grained token | Available |
| Repository scan: SQL, ORM, HTTP, gRPC, queues, databases and git history | Available |
| Table ownership, readers, writers and direct-access detection | Available |
| Public demo workspace with 16 scanned repositories | Available |
| Ecosystem map, impact analysis, expert finder and features, in the app and in the demo | Available |
| Service summaries and feature detection with Amazon Bedrock | Available |
| Change plan: ordered steps, who to tell and a checklist to copy | Available |
| Chat in English and Spanish with Amazon Bedrock, over the graph and with its sources | Available |
| Features explained for developers or for product people | Available |
| Vector search over the summaries | Planned |

## Example: the live demo

The [demo](https://khipufy.com/app/demo) is an online store split into 16 repositories. It is based on the [OpenTelemetry Demo](https://github.com/open-telemetry/opentelemetry-demo) (Apache 2.0) with pseudonymous authors, plus `legacy-backoffice`, a PHP monolith written for this project to represent a legacy system.

Khipufy finds 14 services and 4 tables in it. This is what it reports about who touches each table:

| Table | Owner | Writes | Reads |
| --- | --- | --- | --- |
| `accounting.order` | `accounting` | `accounting`, `legacy-backoffice` (direct) | `legacy-backoffice` (direct) |
| `accounting.orderitem` | `accounting` | `accounting` | `legacy-backoffice` (direct) |
| `accounting.shipping` | `accounting` | `accounting` | `legacy-backoffice` (direct) |
| `catalog.products` | `product-catalog` | `legacy-backoffice` (direct) | `product-catalog`, `legacy-backoffice` (direct) |

"Direct" means that a service reaches a table it does not own. Here, the monolith writes to `accounting.order` and `catalog.products` without going through the services that own them, so changing either table can break it.

## How it works

1. **Connect.** The workspace owner pastes a fine-grained GitHub token with three read-only permissions: Contents, Metadata and Pull requests.
2. **Scan.** One Lambda execution per repository downloads the default branch and reads up to 3,000 commits and the reviews of the latest 250 merged pull requests.
3. **Extract.** Rules in [`functions/src/scanner/`](functions/src/scanner) turn the files and the history into nodes, edges and evidence. No language model takes part in this step, so the same commit gives the same connections.
4. **Store.** The `apply_scan` SQL function saves the graph and drops what the repository no longer contains.
5. **Explore.** The app shows the map, the experts, the impact of a change with its plan, and a [chat](docs/features/ask.md) that answers from the same graph.

What the rules look for:

| Finding | Signals | Rules |
| --- | --- | --- |
| Table access | SQL in `.sql` files and inside strings of any language, with read or write | [`sql.mjs`](functions/src/scanner/sql.mjs) |
| Mapped tables | ORM mappings in C#, Java, Kotlin, Python, Ruby, PHP, TypeScript and Go | [`orm.mjs`](functions/src/scanner/orm.mjs) |
| Service calls | HTTP clients, gRPC stubs and service addresses in environment variables | [`connections.mjs`](functions/src/scanner/connections.mjs) |
| Queues | Producers, consumers and topic names, such as Kafka, RabbitMQ and SQS | [`connections.mjs`](functions/src/scanner/connections.mjs) |
| Databases | Connection strings and drivers, plus a flag for hardcoded passwords, never their value | [`connections.mjs`](functions/src/scanner/connections.mjs) |
| People | Commits and reviews per person and service | [`people.mjs`](functions/src/scanner/people.mjs) |

Static analysis has limits: names built at runtime, dynamic SQL and unusual frameworks can be missed. That is why every connection carries its confidence.

## The graph model

The graph lives in Postgres, in two main tables: `nodes` and `edges`. The full schema is in [`migrations/`](migrations).

**Node kinds**

- System: `repo`, `service`, `endpoint`, `database`, `table`, `topic`, `external`
- Product: `domain`, `feature`
- People: `person`

**Edge kinds**

| Edge | Meaning |
| --- | --- |
| `contains` | A repo contains a service, or a database contains a table |
| `calls` | A service calls another one |
| `publishes`, `consumes` | A service writes to or reads from a queue |
| `reads`, `writes` | A service reads or writes a table |
| `owns` | A service owns a table, usually because its repo creates it |
| `uses` | A service uses a database or an external API |
| `implements` | A service implements a feature |
| `part_of` | A feature belongs to a domain |

The scanner's rules fill the system and people kinds. [Summaries](docs/features/summaries.md) written by a model fill `domain`, `feature`, `implements` and `part_of`. `endpoint` is defined, but nothing fills it yet.

**Confidence** goes from 0 to 1. **Evidence** stores the path, lines and commit of each finding.

**Queries built into the database**

| Object | What it answers |
| --- | --- |
| `table_access` (view) | Who reads or writes each table, and who does it without owning it |
| `expertise` (view) | Who knows each service. Commits and reviews lose weight as they age, and bots are left out |
| `graph_deps` (view) | Every edge as "dependent depends on dependency" |
| `impact(start_id, max_depth, min_confidence)` | Everything affected by a change, up to 6 hops, with the path and the combined confidence |
| `match_chunks(query_embedding, match_count)` | The summaries closest to a question. It has no data yet: vector search is planned |

## Architecture

```mermaid
flowchart LR
  browser[Browser] --> app[Next.js app<br/>Amplify Gen 3]
  app -->|user session, RLS applies| db[(Postgres<br/>Amplify backend)]
  app -->|user JWT| api[API function<br/>Lambda]
  api -->|encrypted token| ssm[SSM Parameter Store]
  api -->|one execution per repo| scan[scan-repo function<br/>Lambda]
  ssm --> scan
  scan -->|read-only| github[GitHub]
  scan -->|graph| db
  app -->|questions and graph facts| bedrock[Amazon Bedrock]
  scan -->|names and README| bedrock
```

| Part | Technology | Why |
| --- | --- | --- |
| Web app | Next.js 16 (App Router, TypeScript), Node 24, on Amplify Gen 3 | Landing page and app in one deployment |
| Backend | Managed Postgres and Data API from Amplify Gen 3 | The graph, the rules and the limits live next to the data |
| Sign-in | Better Auth, included in the Amplify backend | Email and password with verification |
| Scanner | Two Lambda functions deployed with AWS SAM | Scans take up to 15 minutes and stay out of the web app's compute |
| Chat | Amazon Bedrock through the Amplify integration, with the AI SDK | No API keys to keep |
| Summaries | Amazon Bedrock with the role of the Lambda function | They run after each scan |

## Security and privacy

- **Source code is never stored.** Khipufy keeps file paths, line numbers and the resulting graph.
- **GitHub access only reads.** The token is encrypted in SSM Parameter Store and never returns to the browser.
- **Companies are isolated by row level security.** Every table with company data has it enabled, and [`tests/rls.test.mjs`](tests/rls.test.mjs) checks it as two users and as a visitor.
- **Clients can't write to the graph.** Only the scanner does, with a service role. The app server uses that role only to count questions and their cost.
- **Emails are not stored in the graph.** A person is a GitHub login, or a SHA-256 hash of the email when there is no login.
- **Limits are enforced in the database.** A new account gets 5 repositories, one scan per repository per day and 5 USD of model use per month. A visitor gets 20 demo questions per day.
- **The model reads the graph, not the code,** through read-only tools and with the access of whoever asks.

## Run it locally

You need Node 24, Docker, and the AWS CLI v2 with the `amplifygen3` commands.

```bash
git clone https://github.com/davidcasr/khipufy.git
cd khipufy
npm install
aws amplifygen3 local run
```

`local run` starts Postgres, sign-in and a mail catcher in Docker, applies the migrations and starts the app at http://localhost:3000. Run `aws amplifygen3 local status` to see every address, including the inbox with the verification emails.

To connect GitHub and scan repositories, also start the scan API:

```bash
echo "SCAN_API_URL=http://localhost:3002" >> .env.local   # then restart `local run`
cd functions
npm install
export BACKEND_URL=http://localhost:3001 BACKEND_PUBLISHABLE_KEY=hpk_v1.local
export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=us-east-2
npm run dev
```

These values are not secrets: `hpk_v1.local` is the fixed key of the local stack, which accepts any AWS credentials.

### Environment variables of the app

| Variable | Required | Purpose |
| --- | --- | --- |
| `AMPLIFY_BACKEND_URL`, `AMPLIFY_BACKEND_PUBLISHABLE_KEY` | Yes | Set by Amplify, both locally and when deployed |
| `SCAN_API_URL` | To scan | Address of the API function |
| `CHAT_BEDROCK_MODEL_ID`, `CHAT_BEDROCK_REGION` | No | Model of the chat, set by the Bedrock integration. Without it, the graph answers on its own |
| `BEDROCK_GLOBAL_BUDGET_USD` | No | Monthly Bedrock cap of the whole app. Default: 30 |
| `NEXT_PUBLIC_SITE_URL` | No | Public address, for metadata and email links |
| `NEXT_PUBLIC_DEMO_URL` | No | Address of the demo. Default: `/app/demo` |
| `NEXT_PUBLIC_SHOW_GITHUB` | No | `true` shows the GitHub link on the landing page |
| `NEXT_PUBLIC_CONTACT_EMAIL` | No | Contact address on the privacy page |

### Checks

```bash
npm run lint
npm run build
npm run check:docs             # links, names and lengths of the docs
npm run test:db                # access rules; needs the local stack
npm run test:unit              # who counts as one visitor of the demo
npm run test:graph             # graph queries; needs DATABASE_URL, see docs/features/graph-queries.md
npm --prefix functions test    # scanner and API; needs the local stack
```

## Deploy

```bash
aws amplifygen3 deploy                    # preview
aws amplifygen3 deploy --env production
```

The app goes first, because its migrations create what the functions need. The steps for the Lambda functions are in [`functions/README.md`](functions/README.md).

## Repository map

| Path | What is there |
| --- | --- |
| [`amplify.jsonc`](amplify.jsonc) | Amplify Gen 3 app, environments and sign-in settings |
| [`migrations/`](migrations) | SQL schema: graph, row level security, limits and queries |
| [`src/app/(en)`](src/app/%28en%29), [`src/app/(es)`](src/app/%28es%29) | Landing page in English and Spanish |
| [`src/app/(app)`](src/app/%28app%29) | Account, setup, workspace and demo pages |
| [`src/components/`](src/components) | Landing page and app components |
| [`src/lib/`](src/lib) | Backend clients, graph queries and the scan API client |
| [`src/i18n/`](src/i18n) | Every visible text, in English and Spanish |
| [`src/styles/`](src/styles) | Design tokens and stylesheets |
| [`functions/src/scanner/`](functions/src/scanner) | Extraction rules |
| [`functions/src/`](functions/src) | API function, scan function and GitHub client |
| [`functions/template.yaml`](functions/template.yaml) | AWS SAM template |
| [`tests/`](tests), [`functions/test/`](functions/test) | Database access tests, and scanner and API tests |
| [`docs/`](docs/README.md) | Feature docs, decision records and the work log |
| [`docs/system-design.html`](docs/system-design.html) | Design system (in Spanish) |
| [`CLAUDE.md`](CLAUDE.md), [`AGENTS.md`](AGENTS.md) | Instructions for coding agents (`CLAUDE.md` is in Spanish) |

## Conventions

- Infrastructure is code: it lives in `amplify.jsonc`, `migrations/` or `functions/template.yaml`.
- A schema change is a new migration. Applied migrations are never edited.
- Every table with company data has row level security.
- Visible text goes in `src/i18n/en.ts` and `src/i18n/es.ts`, never in components.
- Colors and sizes come from `src/styles/tokens.css`.
- Code, names and commit messages are in English.

## Glossary

| Term | Meaning in this project |
| --- | --- |
| Workspace | One company: its repositories, graph and people |
| Service | The running program in a repository. A repository without code has none |
| Owner of a table | The service whose repository creates the table, or whose name matches its schema |
| Direct access | A service reads or writes a table that another one owns |
| Confidence | How sure Khipufy is about a connection, from 0 to 1 |
| Evidence | The file, lines and commit that support a connection |
| Impact | Everything that depends, directly or not, on what is about to change |
| Khipu | Inca record made of cords and knots, the origin of the name |

## License

[GNU Affero General Public License v3.0](LICENSE). If you run a modified version as a network service, you must offer its source code to the people who use it.
