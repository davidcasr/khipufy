---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
  - "src/app/**/*.ts"
  - "docs/system-design.html"
---
# Khipufy design system

The short version of `docs/system-design.html`, which holds every definition
with its exact value. Read the section you need there before styling
something new. If the two disagree, the document wins.

## Sources, in order

1. The [design system artifact](https://claude.ai/artifact/G6K4khTrT5SJJJbgmsnGru)
   and, for landing measures, the [approved landing](https://claude.ai/artifact/DkNpdtotzSmfJcGL1FEnz6).
2. `docs/system-design.html`: the copy in this repo, plus what the project added.
3. `src/styles/tokens.css`: the same values as CSS variables.

A value changes in the artifact first, then in the document and `tokens.css`
in one PR. If they disagree, stop and ask which one is right.

## Tokens

- Colors, type, spacing, radii and control heights come from `tokens.css`.
  In new code, a raw color or a raw size that has a token is a bug.
- Need a value that has no token? Ask before adding one, and add it to the
  document in the same PR.
- Raw colors are allowed only in `src/app/icon.svg` and CSS masks.

## Control sizes

The visible height and the touch target are separate things:

| Control | Visible height |
| --- | --- |
| App buttons, inputs and options | `--control-md` (40px) |
| Buttons inside tables | `--control-sm` (32px) |
| Top bar buttons, language switch, theme button, question chips | `--control-nav` (36px) |
| Landing hero buttons (`.btn.lg`) | `--control-hero` (44px) |
| Landing form | `--control-lg` (48px) |

- The 44px target (`--hit`) is an invisible `::before`, as in `.btn`. **Never
  set `height` or `min-height` to 44px to reach it**: that shipped once and
  made the controls too big.
- Buttons live once, in `src/styles/controls.css`, loaded by the app and the
  public site: `.btn`, `.primary`, `.small`, `.lg`, `.icon` and `.glow`.
  Don't redefine `.btn` in `landing.css` or `app.css`; only the top bar of each
  may set its height.
- The other shared controls (language switch, brand, top bar) still exist in
  both `landing.css` and `app.css`. When one changes, change the other too.

## Color

- Monochrome, with no accent color. One primary button (`--inverse`) per screen.
- `--danger`, `--warning`, `--success` and `--info` mean a graph state or a
  system message. Never decoration, never a large fill.
- In the graph, a state is an 8px dot or a border, plus text that a screen
  reader can read.
- Dark by default. Never use `prefers-color-scheme`.
- The light theme is only chosen by hand, with the theme button in the top bar
  of the app and of the public site. Both open dark and share the choice. Check
  every screen you change, app or site, in both themes.

## Type, shape and motif

- Geist for the interface, Geist Mono for code, repos, services, paths, figures
  and labels. No third family, no weight above 600.
- 1px borders instead of shadows. Shadows only on popovers and toasts.
- Cards: `--radius-lg`. Buttons and inputs: `--radius-md`. Node chips and
  avatars: `--radius-full`.
- Khipu cords are always straight. No illustrations or gradients.
- Line icons, 16px with a 1.5px stroke. No filled icons, no emoji.
- The logo lives once, in `src/components/logo.tsx`.

The landing has a closed list of exceptions ("Excepciones" in the document).
They don't extend to the app.

## Before opening a PR that changes UI

1. Measure the changed controls in a browser at 1440 and 375px, in both themes, and compare
   them with the "Controles" table. Reading the CSS is not enough: a later
   rule can override the one you edited.
2. Check that the page doesn't scroll sideways at 375px.
3. Run the `design-system-guardian` agent on the changed files.
