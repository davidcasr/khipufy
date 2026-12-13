---
paths:
  - "docs/**/*.md"
  - "README.md"
  - "functions/README.md"
---
# Documentation rules

Templates are in the `write-docs` skill. Use it to create a feature doc, a
decision or a log entry.

- **English, Markdown, one topic per file.** The only exception is
  `docs/system-design.html`. Diagrams go in Mermaid.
- **The repo is public.** No secrets, account ids, personal data, names of
  private repositories or business strategy from `.contexto/`.
- **Don't copy what the code already says.** Link to the file. Schema, types and
  exact values that change often stay in the code.
- **Write only what you verified** in the code or in a run. Say what was not
  checked.

| Folder | Length | Rule |
| --- | --- | --- |
| `docs/features/` | Up to 150 lines | Describes the present. Rewrite it, don't append history |
| `docs/decisions/` | Up to 40 lines | Once accepted, only `Status` changes. To change a decision, add a new record and mark the old one `Superseded by NNNN` |
| `docs/log/` | About 15 lines; up to 50 for a deploy or an incident | Never edit or delete an entry from another day. Correct it in a new one |

- File names: `features/<topic>.md`, `decisions/NNNN-<verb-phrase>.md`,
  `log/YYYY-MM-DD-<topic>.md`. Lowercase with hyphens.
- `npm run check:docs` checks links, names, lengths and titles. It also runs on
  every PR.
- Every relative link must work. If you rename a file, fix its links.
- A decision that only lives in the log gets lost: if it still matters next
  month, it needs a record in `docs/decisions/`.
