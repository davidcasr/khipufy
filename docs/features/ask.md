# Ask

A chat about the company's software, in English and Spanish. A Bedrock model answers by walking the graph and shows the files behind the answer. It works in the workspace and, without an account, in the demos. Coding agents can use some of the same tools through the [MCP server](mcp-server.md).

## How it works

1. A question that is only a name opens that node. Anything else goes to `POST /api/ask`.
2. `start_question` checks the limits and reserves the most an answer can cost.
3. The model looks things up with six read-only tools: search, overview, node, impact, experts and person. They use the same code as the screens and the visitor's own access, so row level security applies.
4. The text streams to the browser with the nodes and files each tool returned. Names become links. The sources list keeps the connections whose two ends appear in the answer, each file with what the rule saw in that line and its commit.
5. Under the answer, a card shows the first node the model looked up in the three layers: its features and domain, its services and data, and who knows it. The answer without a model shows the same card.
6. `finish_question` replaces the reserve with the real cost.

The model never sees source code: the graph doesn't have it ([decision 0006](../decisions/0006-answer-questions-with-graph-tools.md)).

## API

`POST /api/ask`, JSON only, with `{ demo, turns: [{ role, content }] }`. `demo` is the name of a demo (`demo`, or `demo-bank` where it exists), or `false` for the workspace. The last turn is the question, up to 500 characters. The answer is an AI SDK message stream. Errors come as `{ error: "<code>" }`:

| Code | Status | Meaning |
| --- | --- | --- |
| `bad_request` | 400, 415 | Invalid body, or not JSON |
| `not_signed_in` | 401 | A workspace question without a session |
| `question_limit_reached` | 429 | The visitor used the demo's questions of the day |
| `budget_reached` | 429 | The workspace or the app has no model budget left |
| `unavailable` | 503 | No model is configured, or the limits can't be checked |

## Settings

| Variable of the app | Purpose |
| --- | --- |
| `CHAT_BEDROCK_MODEL_ID`, `CHAT_BEDROCK_REGION` | Set by the `khipufy_chat` integration. Without a model, the graph answers on its own |
| `BEDROCK_GLOBAL_BUDGET_USD` | Monthly cap for the whole app, shared with the scanner. Default: 30 |

## Rules and edge cases

- **Without a model**, or when a limit is reached, `?by=graph` answers the question by matching names and words. The chat offers it as a button.
- **Demo limit:** 20 questions per visitor and UTC day, in each demo. Members have no daily limit, only the budget of their workspace.
- **Budget:** it is the same one that [summaries](summaries.md) use. An answer that dies halfway keeps its reserve, so the count is never low.
- **Unknown model prices count high.** Add the price of a new model in `model.ts`.
- **Length:** 6 steps per answer, the last one without tools, and the latest 7 turns as memory.
- **Who asked** is stored as a hash with a secret and the date, and deleted after two days. Questions and answers are not stored.
- **A visitor** is the address in `cloudfront-viewer-address`, which CloudFront sets and the browser cannot replace. An IPv6 visitor is their /64 network. People behind one shared address, such as an office, share the 20 questions. Locally the header is missing, so everyone is the same visitor.
- **The text is the model's.** It can misread a fact the tools gave it, which is why the sources and the full analysis are next to it.

## Key files

- [`route.ts`](../../src/app/api/ask/route.ts): validation, limits and the stream
- [`tools.ts`](../../src/lib/chat/tools.ts), [`instructions.ts`](../../src/lib/chat/instructions.ts): what the model can read and how it must answer
- [`limits.ts`](../../src/lib/chat/limits.ts), [`model.ts`](../../src/lib/chat/model.ts): reserve, cost and prices
- [`visitor.ts`](../../src/lib/chat/visitor.ts): who counts as one visitor
- [`add_chat_limits.sql`](../../migrations/20261225090000_add_chat_limits.sql): the two functions behind the limits
- [`chat.tsx`](../../src/components/app/chat.tsx): the conversation
- [`ask.ts`](../../src/lib/ask.ts): the answer without a model

## Test it

`npm run test:graph` covers the limits and `npm run test:unit` covers who counts as one visitor. To try the chat locally, set the two `CHAT_` variables and AWS credentials in `.env.local`. It spends money on Bedrock.
