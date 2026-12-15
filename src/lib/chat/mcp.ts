import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import { getDictionary } from "@/i18n";
import type { Scope } from "../scope";
import { graphTools } from "./tools";

/** The tools of the chat that answer what an agent asks before it changes code. */
const TOOLS = ["search_graph", "describe_node", "analyze_impact", "find_experts"] as const;

/** An MCP server over one graph. Agents read English, so the texts do not follow the visitor's language. */
export function mcpServer(scope: Scope) {
  const server = new McpServer(
    { name: "khipufy", version: "1.0.0" },
    {
      instructions: `Khipufy's graph of ${scope.name}: services, tables, queues, features and who knows them, read from source code and git history. Before changing a table, queue or service, call analyze_impact: it lists what breaks with file and line, who to tell and the steps in order. describe_node says who reads and writes a table. Every connection has a confidence from 0 to 1; check the low ones in the code.`,
    },
  );
  const tools = graphTools(scope, getDictionary("en").app, "en", () => {}, { layers: false });
  for (const name of TOOLS) {
    const { description, inputSchema, execute } = tools[name] as { description: string; inputSchema: unknown; execute: unknown };
    server.registerTool(
      name,
      { description, inputSchema: inputSchema as z.ZodObject, annotations: { readOnlyHint: true, openWorldHint: false } },
      async (input) => {
        try {
          const run = execute as (input: unknown, options: unknown) => Promise<object>;
          const answer = await run(input, { toolCallId: name, messages: [] });
          return { content: [{ type: "text", text: JSON.stringify(answer) }], isError: "error" in answer };
        } catch (cause) {
          // Only the name: a message could show how the database is built.
          console.error("mcp_failed", name, cause instanceof Error ? cause.name : "unknown");
          return { content: [{ type: "text", text: JSON.stringify({ error: "unavailable" }) }], isError: true };
        }
      },
    );
  }
  return server;
}
