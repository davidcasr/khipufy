import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { mcpServer } from "@/lib/chat/mcp";
import { DEMOS } from "@/lib/demos";
import { getScope } from "@/lib/scope";

/** Far above any question: the tools take a name and a word. */
const MAX_BODY = 32_000;
const refuse = (status: number, headers?: HeadersInit) => Response.json({ error: status === 404 ? "not_found" : "bad_request" }, { status, headers });

/**
 * The graph of a demo for coding agents, over MCP. Each request stands alone: no session, no stream, no
 * model and no writes. It reads as a visitor, so row level security shows it the demos and nothing else.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/mcp/[demo]">) {
  const slug = (await params).demo;
  const demo = DEMOS.find((one) => one === slug);
  if (!demo) return refuse(404);
  const text = await request.text();
  if (text.length > MAX_BODY) return refuse(413);
  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(text);
  } catch {
    return refuse(400);
  }
  // One message per request: a batch would multiply the queries of a single call.
  if (Array.isArray(parsedBody)) return refuse(400);

  const server = mcpServer(await getScope(demo));
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request, { parsedBody });
}

/** Clients ask with GET for a stream of notifications. There are none. */
export const GET = () => refuse(405, { Allow: "POST" });
