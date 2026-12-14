# Repository scan

Turns a GitHub repository into nodes, connections and evidence. It is the only writer of the system and people layers.

## How it works

1. The app server calls the API function with the user's session ([`scan-api.ts`](../../src/lib/scan-api.ts)).
2. `request_scan` checks, in the database, that the caller owns the workspace and is within its limits. Then it queues the scan.
3. The API starts one execution of `scan-repo` per repository.
4. `scan-repo` downloads the default branch at one commit, plus its commits and reviews.
5. The rules in [`scanner/`](../../functions/src/scanner) produce the graph. No model takes part ([decision 0005](../decisions/0005-find-connections-with-rules.md)).
6. `apply_scan` saves it in one transaction and removes what the repository no longer has.
7. [Summaries](summaries.md) run last. Their failure doesn't fail the scan.

## API

One address (`SCAN_API_URL`), `POST` only, with `Authorization: Bearer <user JWT>` and a JSON body. Only the workspace owner can call it. The app server is the only intended client.

| `action` | Other fields | Answer |
| --- | --- | --- |
| `connect` | `token` (fine-grained, `github_pat_…`) | `{ login }` |
| `repos` | none | `{ repos: [{ fullName, defaultBranch, language, pushedAt }] }` |
| `scan` | `repoIds` (UUIDs, up to 50) | `{ failed: [{ repoId, error }] }` |

`scan` answers 200 even when some repositories fail to start: read `failed`. Progress is in the `scans` table.

Errors come as `{ error: "<code>" }`:

| Code | Status | Meaning |
| --- | --- | --- |
| `bad_request` | 400, 405 | Invalid body or action, or not a `POST` |
| `not_signed_in` | 401 | The session is missing, expired or forged |
| `not_allowed` | 403 | The caller owns no workspace |
| `token_format`, `token_invalid`, `token_no_repos` | 400 | The GitHub token can't be used |
| `not_connected` | 400 | The workspace has no GitHub token |
| `repo_not_accessible` | 400 | GitHub denied access |
| `github_unavailable`, `unavailable` | 502 | GitHub or the database did not answer, or GitHub's rate limit was reached |
| `internal_error` | 500 | Anything else. The detail is only in the logs |

Inside `failed`, the codes are `not_allowed`, `scan_limit_reached`, `budget_reached` and `unavailable`. A scan that fails later keeps its code in `scans.error`, including `repo_empty`, `repo_too_large`, `save_failed` and `timed_out`.

## Rules and edge cases

- **Limits of a new workspace:** 5 repositories and one scan per repository per day. Failed scans don't count. Removing and adding a repository again doesn't reset the workspace's total.
- **Dead scans:** one that hasn't finished after 20 minutes is marked `timed_out` at the next request.
- **Size:** files over 512 KB are skipped. A repository over 2 GB unpacked, or 120 MB of text, fails with `repo_too_large`.
- **History:** up to 3,000 commits, and the reviews of the latest 250 merged pull requests. Without permission to read pull requests, the scan continues without reviews.
- **Repositories without code**, such as infrastructure, have no service. Their findings hang from the repository.
- **Table owner:** the service whose repository creates the table, or whose name matches the table's schema. Rows inserted next to a `CREATE TABLE` are seed data, not a write.
- **Unknown services:** a call to a repository that isn't in the workspace creates a placeholder, which that repository takes over when it is scanned.
- **Large graphs:** the Data API accepts 1 MiB, so evidence is cut first, then the people who left longest ago.
- **Deployment files** (Kubernetes manifests and Compose) are read for the address behind each variable, never for users or passwords. `apply_scan` uses them to [join what several repositories say](graph-queries.md).
- **An author without a name** in git appears as "Unknown author".
- **What it misses,** and how often, is in [Scan accuracy](scan-accuracy.md).

## Security

- The GitHub token is stored in SSM Parameter Store, encrypted, one per workspace. It never returns to the app or reaches the logs.
- Logs and stored errors carry codes, not messages, because a message could quote a secret.
- A password found in the code is reported by its location, never its value.
- People are stored as a GitHub login or a hash of the email.

## Key files

- [`api.mjs`](../../functions/src/api.mjs): API actions and authorization
- [`scan-repo.mjs`](../../functions/src/scan-repo.mjs): the steps of one scan
- [`github.mjs`](../../functions/src/github.mjs): GitHub calls and their limits
- [`scanner/index.mjs`](../../functions/src/scanner/index.mjs): how findings become a graph
- [`template.yaml`](../../functions/template.yaml): functions, permissions and settings

## Test it

`npm --prefix functions test` needs the local stack (`aws amplifygen3 local run`).
