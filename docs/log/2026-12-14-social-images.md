# 2026-12-14 · Images for social networks

- **Done:** shared links show the designed image, one per language, from `public/og`. It replaces the one that `next/og` drew. The app pages, with the public demo, had no image and now use it too.
- **Decision:** static PNG files instead of code, because the design is final and they need no compute. If the headline changes, export both files again.
- **Checked:** lint, build, and the Open Graph and Twitter tags of the landing, privacy, sign-in and demo pages in a local production build. **Not checked:** the preview in each social network, which needs the deploy.

## Next

- After the deploy, open the links in the LinkedIn Post Inspector to refresh its cache.
