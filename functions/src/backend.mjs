import { createClient } from "@aws-amplifygen3/backend-client-js";
import { KnownError } from "./errors.mjs";

const url = () => process.env.BACKEND_URL;

/** The Data API as the signed-in user: row level security applies. */
export const userClient = (jwt) =>
  createClient(url(), process.env.BACKEND_PUBLISHABLE_KEY, { webTokenProvider: async () => jwt });

/** The Data API as service_role, signed with this function's own role. It bypasses row level security. */
export const adminClient = (awsCredentialsProvider = roleCredentials) => createClient(url(), { awsCredentialsProvider });

const roleCredentials = async () => ({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  sessionToken: process.env.AWS_SESSION_TOKEN,
});

/**
 * Ids travel in the address of the request, and the firewall of Amplify blocks a query over 2048 bytes: about
 * 50 ids. The local backend has no firewall, so a longer list only fails once deployed.
 */
const IDS_PER_REQUEST = 40;

/** Reads a list of ids in parts: read(part) is the query for one of them. */
export async function inParts(ids, read) {
  const parts = Array.from({ length: Math.ceil(ids.length / IDS_PER_REQUEST) }, (_, i) => ids.slice(i * IDS_PER_REQUEST, (i + 1) * IDS_PER_REQUEST));
  return (await Promise.all(parts.map(async (part) => rows(await read(part))))).flat();
}

/** Returns the rows of a query or throws. The error keeps the database's code only. */
export function rows({ data, error }) {
  if (error) {
    console.error("database_error", error.code ?? error.name);
    throw new KnownError("unavailable", 502);
  }
  return data;
}
