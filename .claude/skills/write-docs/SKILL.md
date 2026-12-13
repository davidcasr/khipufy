---
name: write-docs
description: Templates and steps for Khipufy's documentation in docs/. Use when closing a work session or task (log entry), making or changing an architecture decision (decision record), or documenting a feature or endpoint.
---

# Write docs

Follow `.claude/rules/docs.md` for language, length and privacy. Read the code
before describing it, and leave out any section with nothing to say.

## Which one

| What happened | Write |
| --- | --- |
| A task or session ended with a merged change, a deploy or something learned | Log entry |
| You chose between real options, and changing it later would be costly | Decision record, linked from the log |
| Behavior changed, or a feature has rules that the code doesn't make obvious | Feature doc |
| A typo, a style fix or a refactor | Nothing |

## Log entry: `docs/log/YYYY-MM-DD-<topic>.md`

One file per session. If the same work continues on the same day, extend that
day's file. Take times, costs and results from real output. The hackathon
article uses these entries, so keep the numbers and what the `aws-amplify`
skill contributed.

```md
# YYYY-MM-DD · Short title

- **Done:** what changed (PR or commit)
- **Skill (`aws-amplify`):** what it contributed, if it was used
- **Decision:** what and why, with a link to its record
- **Checked:** what was tested and how. **Not checked:** what was not
- **Numbers:** times, tokens, costs

## Problems

- **Symptom.** Cause. Fix: solution.

## Next

- Next step
```

## Decision record: `docs/decisions/NNNN-<verb-phrase>.md`

Use the next free number. Only list alternatives that were really considered.
If you don't know why something was chosen, ask.

```md
# NNNN. Decision in the imperative

- **Status:** Accepted
- **Date:** YYYY-MM-DD

## Context

The problem and what limits the options.

## Decision

What we do.

## Alternatives

- **Option:** why not.

## Consequences

- What gets easier, what gets harder and what to watch.
```

## Feature doc: `docs/features/<topic>.md`

```md
# Feature name

What it does and for whom, in one or two sentences.

## How it works

Numbered steps, or a diagram.

## API

Actions, fields, answers and error codes, if it has any.

## Rules and edge cases

Limits, exceptions and known limitations.

## Key files

- [`file`](path): what it holds

## Test it

The exact command and what it needs.
```

## Before you finish

1. Compare every limit, code and name with the source.
2. Run `npm run check:docs`.
3. Search the text for emails, tokens, account ids and private repository names.
4. For a new feature doc, add its row to `.claude/rules/docs-sync.md`.
