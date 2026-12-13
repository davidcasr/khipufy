# Khipufy documentation

Markdown, in English, versioned with the code it describes. Start with the [project README](../README.md) for what Khipufy is and how to run it.

| Folder | Answers | How it changes |
| --- | --- | --- |
| [`features/`](features) | What a feature does today, its rules and its limits | Updated in the same PR as the code |
| [`decisions/`](decisions) | Why we chose one option over another | Never rewritten: a new record replaces an old one |
| [`log/`](log) | What happened, what failed and what we learned | Only grows: one new file per work session |
| [`system-design.html`](system-design.html) | Design system, in Spanish. HTML because it shows the real colors and components | Updated with any new design value |

If two documents disagree, the code wins, then `features/`, then the latest accepted decision. The log describes a moment, not the present.

The database schema is not documented here: [`migrations/`](../migrations) is the source, with comments.

Working with a coding agent? The rules are in [`.claude/rules/docs.md`](../.claude/rules/docs.md), and the templates in the [`write-docs` skill](../.claude/skills/write-docs/SKILL.md).
