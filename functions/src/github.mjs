// The few GitHub calls Khipufy needs. All of them only read.
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";
import { extract } from "tar-stream";
import { KnownError } from "./errors.mjs";
import { classify, MAX_FILE_BYTES } from "./scanner/index.mjs";

const MAX_REPO_PAGES = 5;
const MAX_COMMIT_PAGES = 30;
const MAX_REVIEW_PAGES = 5;
/** Limits of one repo, so a huge one fails with a reason instead of running out of memory. */
const MAX_TEXT_BYTES = 120 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 2 * 1024 * 1024 * 1024;

const api = () => process.env.GITHUB_API ?? "https://api.github.com";

async function request(token, path, options = {}) {
  let response;
  try {
    response = await fetch(`${api()}${path}`, {
      signal: AbortSignal.timeout(20_000),
      ...options,
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": "khipufy",
        "x-github-api-version": "2022-11-28",
        authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new KnownError("github_unavailable", 502);
  }
  if (response.ok) return response;
  await response.body?.cancel();
  const limited = response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0";
  if (limited || response.status >= 500) throw new KnownError("github_unavailable", 502);
  if (response.status === 401) throw new KnownError("token_invalid");
  // GitHub answers 404 for a repo the token cannot see, and 409 for one without commits.
  if (response.status === 409) throw new KnownError("repo_empty");
  throw new KnownError("repo_not_accessible");
}

/** Who the token belongs to and when it expires. */
export async function readIdentity(token) {
  const response = await request(token, "/user").catch((error) => {
    throw error.code === "repo_not_accessible" ? new KnownError("token_invalid") : error;
  });
  const { login } = await response.json();
  // "2026-12-31 23:59:59 UTC", or with an offset.
  const header = response.headers.get("github-authentication-token-expiration");
  const expires = header ? new Date(header.replace(/ UTC$/, "Z").replace(/^(\S+) /, "$1T").replace(/ ([+-]\d{2})(\d{2})$/, "$1:$2")) : null;
  return { login, expiresAt: expires && !Number.isNaN(expires.getTime()) ? expires.toISOString() : null };
}

/** Repos the token can read, the most recently changed first. */
export async function listRepos(token, pages = MAX_REPO_PAGES) {
  const repos = [];
  for (let page = 1; page <= pages; page++) {
    const batch = await (await request(token, `/user/repos?per_page=100&sort=pushed&page=${page}`)).json();
    repos.push(
      ...batch.map((repo) => ({
        fullName: repo.full_name,
        defaultBranch: repo.default_branch,
        language: repo.language,
        pushedAt: repo.pushed_at,
      })),
    );
    if (batch.length < 100) break;
  }
  return repos;
}

const README = /^readme(\.(md|markdown|rst|txt))?$/i;
const MAX_README_BYTES = 64 * 1024;

const repoPath = (fullName) => `/repos/${fullName.split("/").map(encodeURIComponent).join("/")}`;

/** Text files of the default branch at one commit, without writing anything to disk. */
export async function readFiles(token, fullName) {
  const { sha } = await (await request(token, `${repoPath(fullName)}/commits/HEAD`)).json();
  const response = await request(token, `${repoPath(fullName)}/tarball/${sha}`, { signal: AbortSignal.timeout(300_000) });
  const files = [];
  let readme = "";
  let kept = 0;
  let unpacked = 0;
  const archive = extract();
  archive.on("entry", (header, stream, next) => {
    unpacked += header.size;
    if (unpacked > MAX_UNPACKED_BYTES || kept > MAX_TEXT_BYTES) {
      archive.destroy(new KnownError("repo_too_large"));
      return;
    }
    // The archive has everything inside one folder named after the commit.
    const path = header.name.slice(header.name.indexOf("/") + 1);
    stream.on("end", next);
    // The root README helps the model summarize the repo. It is never stored.
    if (header.type === "file" && README.test(path) && header.size <= MAX_README_BYTES) {
      const chunks = [];
      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("end", () => (readme = Buffer.concat(chunks).toString("utf8")));
      return;
    }
    if (header.type !== "file" || header.size > MAX_FILE_BYTES || !classify(path)) {
      stream.resume();
      return;
    }
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => {
      const content = Buffer.concat(chunks);
      if (content.includes(0)) return;
      kept += content.length;
      files.push({ path, text: content.toString("utf8") });
    });
  });
  try {
    await pipeline(Readable.fromWeb(response.body), createGunzip(), archive);
  } catch (error) {
    throw error instanceof KnownError ? error : new KnownError("github_unavailable", 502);
  }
  return { commitSha: sha, files, readme };
}

async function graphql(token, query, variables) {
  const response = await request(token, "/graphql", { method: "POST", body: JSON.stringify({ query, variables }) });
  const { data } = await response.json();
  if (!data?.repository) throw new KnownError("repo_not_accessible");
  return data.repository;
}

const COMMITS = `query($owner:String!,$name:String!,$sha:GitObjectID!,$after:String){repository(owner:$owner,name:$name){
  object(oid:$sha){... on Commit{history(first:100,after:$after){pageInfo{hasNextPage endCursor}
  nodes{authoredDate additions deletions parents{totalCount} author{name email user{login}}}}}}}}`;
const REVIEWS = `query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){
  pullRequests(first:50,after:$after,states:MERGED,orderBy:{field:UPDATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor}
  nodes{author{login} reviews(first:30){nodes{submittedAt author{login}}}}}}}`;

async function pages(limit, read) {
  const all = [];
  let after = null;
  for (let i = 0; i < limit; i++) {
    const { nodes, pageInfo } = await read(after);
    all.push(...nodes);
    if (!pageInfo.hasNextPage) break;
    after = pageInfo.endCursor;
  }
  return all;
}

export async function readCommits(token, fullName, sha) {
  const [owner, name] = fullName.split("/");
  const commits = await pages(MAX_COMMIT_PAGES, async (after) => (await graphql(token, COMMITS, { owner, name, sha, after })).object.history);
  return commits
    .filter((commit) => commit.parents.totalCount < 2)
    .map(({ author, authoredDate, additions, deletions }) => ({
      name: author.name,
      email: author.email,
      login: author.user?.login ?? null,
      date: authoredDate,
      additions,
      deletions,
    }));
}

export async function readReviews(token, fullName) {
  const [owner, name] = fullName.split("/");
  const pulls = await pages(MAX_REVIEW_PAGES, async (after) => (await graphql(token, REVIEWS, { owner, name, after })).pullRequests);
  return pulls.flatMap((pull) =>
    pull.reviews.nodes
      .filter((review) => review.author && review.submittedAt && review.author.login !== pull.author?.login)
      .map((review) => ({ login: review.author.login, date: review.submittedAt })),
  );
}
