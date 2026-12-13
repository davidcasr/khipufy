import { setLocale } from "@/app/actions/locale";
import { Logo } from "@/components/logo";
import type { Locale } from "@/i18n";
import { getLocale, getText } from "@/i18n/request";
import { ThemeButton } from "./theme-button";

const LOCALES: Locale[] = ["en", "es"];

export async function LanguageForm() {
  const locale = await getLocale();
  const { common } = await getText();
  return (
    <form action={setLocale} className="lang" role="group" aria-label={common.language}>
      {LOCALES.map((option) => (
        <button key={option} name="locale" value={option} lang={option} aria-pressed={option === locale}>
          {option.toUpperCase()}
        </button>
      ))}
    </form>
  );
}

/** Top bar of the pages outside a workspace: account and setup. */
export async function Header({ children }: { children?: React.ReactNode }) {
  const locale = await getLocale();
  const { common } = await getText();
  return (
    <header className="bar">
      {/* The landing is a separate document, so this is a full page load. */}
      <a className="brand" href={locale === "es" ? "/es" : "/"}>
        <Logo size={28} />
        <span>{common.brand}</span>
      </a>
      <div className="bar-end">
        {children}
        <LanguageForm />
        <ThemeButton />
      </div>
    </header>
  );
}
