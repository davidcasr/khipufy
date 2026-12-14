import { getDictionary, type Locale } from "@/i18n";
import { contactEmail } from "@/lib/site";
import { localePath } from "@/lib/site-pages";
import { Footer, Nav } from "./chrome";
import { Effects } from "./effects";

export function Privacy({ locale }: { locale: Locale }) {
  const { privacy } = getDictionary(locale);
  return (
    <>
      <Nav locale={locale} page="/privacy" />
      <main id="main" className="legal wrap">
        <h1>{privacy.title}</h1>
        <p className="mute">{privacy.updated}</p>
        {privacy.sections.map((section) => (
          <div key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.text}</p>
          </div>
        ))}
        <div>
          <h2>{privacy.contactTitle}</h2>
          <p>
            {privacy.contact} <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
          </p>
        </div>
        <p>
          <a href={localePath(locale)}>{privacy.back}</a>
        </p>
      </main>
      <Footer locale={locale} page="/privacy" />
      <Effects />
    </>
  );
}
