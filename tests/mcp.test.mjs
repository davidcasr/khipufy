// The MCP server as a coding agent sees it: npm run test:mcp. Needs the app and the local stack
// (`aws amplifygen3 local run`). The demos can be empty: it only asks for what does not depend on a scan.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const address = (demo) => new URL(`/api/mcp/${demo}`, process.env.APP_URL ?? "http://localhost:3000");
const post = (demo, body) =>
  fetch(address(demo), {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body,
  });

{
  const demo = "demo";
  test(`a client connects and finds four read-only tools`, async () => {
    const client = new Client({ name: "khipufy-tests", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(address(demo)));
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), ["analyze_impact", "describe_node", "find_experts", "search_graph"]);
    assert.ok(tools.every((t) => t.annotations.readOnlyHint && t.inputSchema.type === "object"));

    const unknown = await client.callTool({ name: "describe_node", arguments: { name: "no such node at all" } });
    assert.equal(unknown.isError, true);
    assert.equal(JSON.parse(unknown.content[0].text).error, "not_found");
    const invalid = await client.callTool({ name: "analyze_impact", arguments: { name: "x", change: "drop" } });
    assert.equal(invalid.isError, true);
    await client.close();
  });
}

test("what is not a demo, or not one message, is refused", async () => {
  assert.equal((await post("my-company", "{}")).status, 404);
  assert.equal((await post("demo", "not json")).status, 400);
  assert.equal((await post("demo", "[]")).status, 400);
  assert.equal((await post("demo", JSON.stringify({ text: "x".repeat(40_000) }))).status, 413);
  assert.equal((await fetch(address("demo"))).status, 405);
});
