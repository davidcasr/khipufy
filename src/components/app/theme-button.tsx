import { setTheme } from "@/app/actions/theme";
import { getText } from "@/i18n/request";
import { getTheme } from "@/lib/theme";

/** Shows the theme it switches to: a sun in the dark theme and a moon in the light one. */
export async function ThemeButton() {
  const { app } = await getText();
  const next = (await getTheme()) === "dark" ? "light" : "dark";
  const label = app.theme[next];
  return (
    <form action={setTheme}>
      <button className="btn icon" name="theme" value={next} aria-label={label} title={label}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          {next === "light" ? (
            <>
              <circle cx="8" cy="8" r="2.75" />
              <path d="M8 1v1.25M8 13.75V15M1 8h1.25M13.75 8H15M3.05 3.05l.9.9M12.05 12.05l.9.9M3.05 12.95l.9-.9M12.05 3.95l.9-.9" />
            </>
          ) : (
            <path d="M13.75 9.4A6 6 0 1 1 6.6 2.25a4.75 4.75 0 0 0 7.15 7.15Z" />
          )}
        </svg>
      </button>
    </form>
  );
}
