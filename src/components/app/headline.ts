import { format, type Dictionary } from "@/i18n";
import type { Takeaway } from "@/lib/khipu";

/** The sentence that names why a system needs a look. Shared by the home page and the khipu. */
export function headlineOf({ name, tables, people }: Takeaway, t: Dictionary["app"]["map"]["khipu"]["headline"]) {
  if (tables === 0) return format(people === "gone" ? t.gone : t.alone, { name });
  const words = people === "gone" ? t.bothGone : people ? t.both : t.direct;
  return format(tables === 1 ? words.one : words.many, { name, count: tables });
}
