import { Logo } from "@/components/logo";
import { format, getDictionary, type Locale } from "@/i18n";
import { contactEmail, demoIn, githubUrl, showGithub, youtubeUrl } from "@/lib/site";
import { DEVELOPER_PAGES, localePath, PRODUCT_PAGES, SITE_PAGES, type PageKey, type SitePath } from "@/lib/site-pages";
import { LanguageSwitch } from "./language-switch";
import { Menu, type MenuGroup } from "./menu";
import { PageArt, type ArtName } from "./page-art";
import { ThemeSwitch } from "./theme-switch";

type Props = { locale: Locale; page?: SitePath };
type FooterLink = [name: string, href: string];

const SIGN_IN = "/sign-in";

export function Nav({ locale, page = "" }: Props) {
  const { nav, common, pages } = getDictionary(locale);
  const home = localePath(locale);
  const toPage = (key: PageKey) => ({
    href: localePath(locale, SITE_PAGES[key]),
    name: pages[key].name,
    hint: pages[key].hint,
    art: <PageArt name={key} locale={locale} />,
    current: page === SITE_PAGES[key],
  });
  const toSection = (hash: string, name: string, hint: string, art: ArtName) => ({
    href: `${home}#${hash}`,
    name,
    hint,
    art: <PageArt name={art} locale={locale} />,
    current: false,
  });
  const groups: MenuGroup[] = [
    { name: nav.product, items: PRODUCT_PAGES.map(toPage) },
    { name: nav.developers, items: DEVELOPER_PAGES.map(toPage) },
    {
      name: nav.resources,
      items: [
        toSection("how", nav.how, nav.howHint, "features"),
        toSection("uses", nav.uses, nav.usesHint, "map"),
        toSection("name", nav.name, nav.nameHint, "khipu"),
        toSection("faq", nav.faq, nav.faqHint, "security"),
      ],
    },
    { name: pages.security.name, href: localePath(locale, SITE_PAGES.security), current: page === SITE_PAGES.security },
  ];
  return (
    <nav aria-label={nav.label}>
      <div className="wrap">
        <a className="brand" href={page ? home : "#top"}>
          <Logo size={28} />
          {common.brand}
        </a>
        <Menu groups={groups} text={nav}>
          <a className="btn" href={SIGN_IN}>
            {nav.signIn}
          </a>
          <a className="btn primary" href={demoIn(locale)}>
            {nav.cta}
          </a>
        </Menu>
        {/* Two groups: preferences, then actions. */}
        <div className="nav-group">
          <LanguageSwitch
            current={locale}
            label={common.language}
            paths={{ en: localePath("en", page), es: localePath("es", page) }}
          />
          <ThemeSwitch labels={common.theme} />
        </div>
        <div className="nav-group nav-acts">
          <a className="btn sign-in" href={SIGN_IN}>
            {nav.signIn}
          </a>
          <a className="btn primary" href={demoIn(locale)}>
            {nav.cta}
          </a>
        </div>
      </div>
    </nav>
  );
}

export function Footer({ locale, page = "" }: Props) {
  const { footer, nav, common, pages } = getDictionary(locale);
  const home = localePath(locale);
  const current = localePath(locale, page);
  const toPage = (key: PageKey): FooterLink => [pages[key].name, localePath(locale, SITE_PAGES[key])];
  const github: FooterLink[] = showGithub ? [[footer.github, githubUrl]] : [];
  const columns: { title: string; links: FooterLink[] }[] = [
    { title: nav.product, links: [...PRODUCT_PAGES.map(toPage), [footer.demo, demoIn(locale)]] },
    { title: nav.developers, links: [...DEVELOPER_PAGES.map(toPage), ...github] },
    {
      title: nav.resources,
      links: [
        [nav.how, `${home}#how`],
        [nav.uses, `${home}#uses`],
        [nav.name, `${home}#name`],
        [nav.faq, `${home}#faq`],
      ],
    },
    {
      title: footer.company,
      links: [
        [footer.early, `${home}#join`],
        [footer.contact, `mailto:${contactEmail}`],
        [nav.signIn, SIGN_IN],
      ],
    },
    { title: footer.trust, links: [toPage("security"), [footer.privacy, localePath(locale, "/privacy")]] },
  ];
  return (
    <footer>
      <div className="wrap">
        <div className="foot-cols">
          <div className="foot-brand">
            <a className="brand" href={home}>
              <Logo size={22} />
              {common.brand}
            </a>
            <p>{footer.tagline}</p>
            <div className="foot-icons">
              <a href={youtubeUrl} aria-label={footer.youtube}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="1.25" y="3" width="13.5" height="10" rx="2.5" />
                  <path d="M6.75 6v4L10 8z" />
                </svg>
              </a>
              <a href={`mailto:${contactEmail}`} aria-label={format(footer.email, { email: contactEmail })}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <rect x="1.25" y="3" width="13.5" height="10" rx="1.5" />
                  <path d="M1.75 4.5 8 9l6.25-4.5" />
                </svg>
              </a>
            </div>
            <a className="foot-seal" href={localePath(locale, SITE_PAGES.security)}>
              <b>{footer.seal}</b>
              <span>{footer.sealText}</span>
            </a>
          </div>
          {columns.map(({ title, links }) => (
            <div key={title}>
              <h2>{title}</h2>
              <ul>
                {links.map(([name, href]) => (
                  <li key={name}>
                    <a href={href} aria-current={page && href === current ? "page" : undefined}>
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="foot-end">
          <span>© 2026 {common.brand}</span>
          <span>{footer.built}</span>
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
        </div>
      </div>
    </footer>
  );
}
