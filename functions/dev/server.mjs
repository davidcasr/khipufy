// The API and the scanner on http://localhost:3002, against the local stack. Tokens stay in memory.
// Set SCAN_API_URL=http://localhost:3002 in .env.local for the app to use it.
import { createServer } from "node:http";
import { createApi } from "../src/api.mjs";
import { adminClient } from "../src/backend.mjs";
import { KnownError } from "../src/errors.mjs";
import { createScanner } from "../src/scan-repo.mjs";
import { bedrockModel } from "../src/summaries/model.mjs";

if (!process.env.BACKEND_URL || !process.env.BACKEND_PUBLISHABLE_KEY) {
  console.error("Set BACKEND_URL and BACKEND_PUBLISHABLE_KEY (aws amplifygen3 local status)");
  process.exit(1);
}

const saved = new Map();
const tokens = {
  save: async (workspaceId, token) => void saved.set(workspaceId, token),
  read: async (workspaceId) => {
    if (!saved.has(workspaceId)) throw new KnownError("not_connected");
    return saved.get(workspaceId);
  },
};
const admin = () => adminClient();
// Summaries run only with BEDROCK_MODEL_ID set, and spend real money on Bedrock.
const scan = createScanner({ tokens, admin, ai: bedrockModel() });
const api = createApi({ tokens, admin, startScan: async (event) => void scan(event) });

createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const answer = await api({
    requestContext: { http: { method: request.method } },
    headers: request.headers,
    body: Buffer.concat(chunks).toString(),
  });
  response.writeHead(answer.statusCode, answer.headers).end(answer.body);
}).listen(3002, "127.0.0.1", () => console.log("Scan API on http://localhost:3002"));
