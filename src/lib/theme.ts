import "server-only";
import { cookies } from "next/headers";
import { THEME } from "./cookies";

export type Theme = "dark" | "light";

export function isTheme(value: unknown): value is Theme {
  return value === "dark" || value === "light";
}

/** Theme of the app pages: the saved choice, else dark. The public site reads the same cookie in the browser. */
export async function getTheme(): Promise<Theme> {
  const saved = (await cookies()).get(THEME)?.value;
  return isTheme(saved) ? saved : "dark";
}
