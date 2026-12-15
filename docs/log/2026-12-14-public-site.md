# 2026-12-14 · Public site

- **Done:** seven public pages in both languages, a menu with panels and a footer in columns. See [Public site](../features/public-site.md).
- **Done:** the site links to sign in, the contact address and the YouTube channel.
- **Decision:** no prices for now. The waitlist stays as the way to ask for Khipufy on your own repos.
- **Checked:** types, lint and build, and the 18 addresses in Edge at 1440, 1024 and 375 px, without sideways scroll. Also the menu with mouse, keyboard and phone width. The impact and MCP pages were compared with the answers of the MCP server in production.
- **Not checked:** other browsers and a screen reader.
- **Deployed:** `main` at 17351a5, with the copy fixes of PR #36, from a clean copy. Preview in 36 s and production in 49 s, with no new migrations. The same browser checks passed on both, and on `www.khipufy.com` the MCP server still answers.

## Problems

- **The landing promised things that don't exist.** It said that people can correct a connection, and that AI reads what the rules miss. It also listed knowledge risk and the features as "coming next", and both already work. Fix: the text says what happens today.

## Next

- Second stage: documentation, languages, changelog, about, contact and terms.
