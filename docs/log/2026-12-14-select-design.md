# 2026-12-14 · Dropdown in the design system

- **Done:** the two dropdowns of the impact screen have their own component, `.select`, documented in the [design system](../system-design.html). It is a real `<select>`, so the form still works without JavaScript.
- **Decision:** the menu uses `appearance: base-select`. Browsers without it open their native list.
- **Found in the design review:** the shadow of the menu had only a value for the dark theme, and the option focused with the keyboard was hard to see. Fix: a light value for `--shadow` and the focus ring inside the row.
- **Checked:** types, lint and build. **Not checked:** the menu in a browser, in both themes and on a touch screen.
