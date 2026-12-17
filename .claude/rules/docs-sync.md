---
paths:
  - "functions/src/**"
  - "functions/template.yaml"
  - "migrations/**"
  - "src/lib/**"
  - "src/components/landing/**"
  - "src/components/app/screens/impact.tsx"
  - "src/components/app/node-search.tsx"
  - "src/components/app/recent-impacts.tsx"
---
# Keep the docs in step with this code

If your change alters behavior that a doc describes, update the doc in the same
PR. A refactor with the same behavior needs no doc change.

| Code | Doc |
| --- | --- |
| `functions/src/` (API, GitHub, scanner), `src/lib/scan-api.ts`, limits in `request_scan` | `docs/features/repository-scan.md` |
| `functions/src/summaries/`, model and budget settings | `docs/features/summaries.md` |
| `src/app/api/ask/`, `src/lib/chat/`, `src/lib/ask.ts`, chat limits in SQL | `docs/features/ask.md` |
| Graph views and functions, `src/lib/{impact,people,graph}.ts` | `docs/features/graph-queries.md` |
| `functions/src/scanner/` rules, `tests/accuracy/` | `docs/features/scan-accuracy.md` |
| `src/app/api/mcp/`, `src/lib/chat/mcp.ts`, tools in `src/lib/chat/tools.ts` | `docs/features/mcp-server.md` |
| `src/lib/khipu.ts`, `getKhipu` in `src/lib/map.ts` | `docs/features/khipu-view.md` |
| `src/components/app/screens/impact.tsx`, `node-search.tsx`, `recent-impacts.tsx` | `docs/features/impact-screen.md` |
| `src/components/landing/`, `src/lib/site-pages.ts`, `pages` in the dictionaries | `docs/features/public-site.md` |
| Node or edge kinds, setup, environment variables | `README.md` |

- A new API action, error code, limit or setting always needs its row in the doc.
- If your change contradicts a record in `docs/decisions/`, stop and ask before
  going on.
- A new feature with rules that the code doesn't make obvious gets its own doc,
  and its row in this table.
