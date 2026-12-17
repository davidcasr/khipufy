import { getText } from "@/i18n/request";
import { getTheme } from "@/lib/theme";
import { ThemeToggle } from "./theme-toggle";

/** Reads the saved theme on the server and hands it to the animated monitor button. */
export async function ThemeButton() {
  const { common } = await getText();
  return <ThemeToggle theme={await getTheme()} labels={common.theme} />;
}
