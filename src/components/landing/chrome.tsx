import { Logo } from "@/components/logo";
import { getDictionary, type Locale } from "@/i18n";
import { demoUrl, githubUrl, showGithub } from "@/lib/site";
import { localePath } from "./document";
import { LanguageSwitch } from "./language-switch";

type Props = { locale: Locale; page?: "" | "/privacy" };

export function Nav({ locale, page = "" }: Props) {
  const { nav, common } = getDictionary(locale);
  const home = localePath(locale);
  const links = [
    ["#problem", nav.problem],
    ["#how", nav.how],
    ["#uses", nav.uses],
    ["#name", nav.name],
    ["#faq", nav.faq],
  ];
  return (
    <nav>
      <div className="wrap">
        <a className="brand" href={page ? home : "#top"}>
          <Logo size={28} />
          {common.brand}
        </a>
        <div className="links">
          {links.map(([hash, label]) => (
            <a key={hash} href={page ? home + hash : hash}>
              {label}
            </a>
          ))}
        </div>
        <LanguageSwitch
          current={locale}
          label={common.language}
          paths={{ en: localePath("en", page), es: localePath("es", page) }}
        />
        <a className="btn pri" href={demoUrl}>
          {nav.cta}
        </a>
      </div>
    </nav>
  );
}

export function Footer({ locale }: Props) {
  const { footer, common } = getDictionary(locale);
  return (
    <footer>
      <div className="wrap">
        <a className="brand" href={localePath(locale)}>
          <Logo size={22} />
          {common.brand}
        </a>
        <span>{footer.built}</span>
        <div className="r">
          <a href={localePath(locale, "/privacy")}>{footer.privacy}</a>
          {showGithub && <a href={githubUrl}>{footer.github}</a>}
          <span className="mono">khipufy.com</span>
          <span>© 2026</span>
        </div>
      </div>
    </footer>
  );
}
