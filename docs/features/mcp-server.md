# MCP server

Lets a coding agent, such as Claude Code or Cursor, ask Khipufy what a change breaks before it edits the code. It speaks the Model Context Protocol (MCP) and only reads. Today it serves the public demos.

## Connect

```bash
claude mcp add --transport http khipufy https://www.khipufy.com/api/mcp/demo
```

In Cursor, add `{ "mcpServers": { "khipufy": { "url": "https://www.khipufy.com/api/mcp/demo" } } }` to `.cursor/mcp.json`. The bank example, `/api/mcp/demo-bank`, only exists in preview.

## Tools

| Tool | Input | Answers |
| --- | --- | --- |
| `search_graph` | `words` | Nodes and people by name or by what they do |
| `describe_node` | `name` | Connections with file and line: who reads and writes a table, who calls a service |
| `analyze_impact` | `name`, `change` (`rename`, `remove`, `modify`) | What breaks, features at stake, who to tell and the plan in order |
| `find_experts` | `name` | Who knows it best, and whether they are still active |

They are the same tools that the [chat](ask.md) gives its model, so both answer alike. An unknown name returns `not_found` with similar names.

## API

`POST /api/mcp/<demo>`, with one JSON-RPC message of up to 32,000 characters. The answer is JSON, not a stream.

| Status | Meaning |
| --- | --- |
| 400 | Not JSON, or a batch of messages |
| 404 | That demo does not exist in this environment |
| 405 | Any other method: the server has no session and sends no notifications |
| 413 | The message is too long |

## Rules and edge cases

- **Use the address with `www`.** `khipufy.com` redirects there, and MCP clients do not follow a redirect to another host.
- **No account and no token.** It reads as a visitor, so row level security shows it the demos and nothing else.
- **Private workspaces are not available.** They need an access token per user, which doesn't exist yet.
- **No model runs on the server,** so a call costs nothing on Bedrock. The server has no request limit of its own.
- **Answers are in English,** whatever language the client asks for.

## Key files

- [`route.ts`](../../src/app/api/mcp/%5Bdemo%5D/route.ts): validation and transport
- [`mcp.ts`](../../src/lib/chat/mcp.ts): tools on offer and instructions for the agent
- [`tools.ts`](../../src/lib/chat/tools.ts): the tools themselves

## Test it

`npm run test:mcp` connects with a real MCP client. It needs the app and the local stack running.
