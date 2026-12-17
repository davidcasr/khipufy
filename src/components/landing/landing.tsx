import { Logo } from "@/components/logo";
import { Rich } from "@/components/rich";
import { getDictionary, type Locale } from "@/i18n";
import { demoIn } from "@/lib/site";
import { localePath, SITE_PAGES, type PageKey } from "@/lib/site-pages";
import { Footer, Nav } from "./chrome";
import { Circuit, EcosystemMap, StoryArt } from "./drawings";
import { Effects } from "./effects";
import { HeroDemo, Ranking } from "./hero-demo";
import { Layers } from "./layers";
import { Steps } from "./steps";
import { WaitlistForm } from "./waitlist-form";

const PAIN_ICONS = [
  <path key="search" d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14m9 16-4-4" />,
  <path key="nodes" d="M5 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4m14 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4m-7 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4M7 6h10M6 8l5 8M18 8l-5 8" />,
  <path key="person" d="M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-4 4-6 8-6s7 2 8 6" />,
];
const AUTHORS = [
  ["SG", "Sofía G.", "10:02"],
  ["DC", "Diego C.", "10:31"],
  ["RV", "Ramiro V.", "11:47"],
  ["AL", "Ana L.", "14:15"],
  ["SG", "Sofía G.", "16:40"],
];
const ORDER_PATH = ["storefront-web", "checkout", "payment", "accounting"];

export function Landing({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const more = (page: PageKey) => (
    <a className="more" href={localePath(locale, SITE_PAGES[page])} aria-label={`${t.pages.more}: ${t.pages[page].name}`}>
      {t.pages.more}
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 8h10M9 4l4 4-4 4" />
      </svg>
    </a>
  );
  return (
    <>
      <Nav locale={locale} />
      <main id="main">
        <header className="hero" id="top">
          <Circuit />
          <div className="wrap">
            <h1 className="fade center">{t.hero.title}</h1>
            <p className="lead">{t.hero.lead}</p>
            <div className="acts">
              <a className="btn primary lg glow" href={demoIn(locale)}>
                {t.hero.demo}
              </a>
              <a className="btn lg" href="#join">
                {t.hero.early}
              </a>
            </div>
            <p className="fine center">{t.hero.note}</p>
            <p className="built">{t.hero.built}</p>
            <HeroDemo text={t.hero} />
            <p className="sample">{t.hero.sample}</p>
          </div>
        </header>

        <section id="problem">
          <div className="wrap">
            <div className="head">
              <h2 className="fade">{t.problem.title}</h2>
              <p className="lead">{t.problem.lead}</p>
            </div>
            <div className="prob">
              <div className="pains">
                {t.problem.pains.map((pain, i) => (
                  <div key={pain.title}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      {PAIN_ICONS[i]}
                    </svg>
                    <div>
                      <h3>{pain.title}</h3>
                      <p>{pain.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="thread">
                <div className="th"># backend</div>
                {t.problem.messages.map((message, i) => {
                  const [initials, name, time] = AUTHORS[i];
                  return (
                    <div key={message} className={`msg${i === AUTHORS.length - 1 ? " end" : ""}`}>
                      <span className="av" aria-hidden="true">
                        {initials}
                      </span>
                      <div>
                        <b>{name}</b>
                        <time>{time}</time>
                        <p>{message}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section id="how">
          <div className="wrap">
            <div className="head">
              <h2 className="fade">{t.how.title}</h2>
              <p className="lead">{t.how.lead}</p>
            </div>
            <Steps text={t.how} />
            <div className="lhead">
              <h3 className="lt">{t.how.layersTitle}</h3>
              <p className="mute">{t.how.layersLead}</p>
            </div>
            <div className="lay">
              <Layers names={t.how.layers.map((layer) => layer.name)} />
              <div className="ll">
                {t.how.layers.map((layer) => (
                  <div key={layer.name}>
                    <span className="k">{layer.name}</span>
                    <p>{layer.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="uses">
          <div className="wrap">
            <div className="head">
              <h2 className="fade">{t.uses.title}</h2>
            </div>
            <div className="bento">
              <div className="cell w">
                <div>
                  <h3>{t.uses.impact.title}</h3>
                  <p>{t.uses.impact.text}</p>
                </div>
                <div className="ask">{t.uses.impact.question}</div>
                <div className="mini">
                  <div>
                    <b style={{ background: "var(--danger)" }} />
                    <code>legacy-backoffice</code>
                    <span className="r">{t.uses.impact.raw}</span>
                  </div>
                  <div>
                    <b style={{ background: "var(--warning)" }} />
                    <code>accounting</code>
                    <span className="r">{t.uses.impact.owner}</span>
                  </div>
                </div>
                {more("impact")}
              </div>
              <div className="cell n">
                <div>
                  <h3>{t.uses.expert.title}</h3>
                  <p>{t.uses.expert.text}</p>
                </div>
                <Ranking />
                {more("experts")}
              </div>
              <div className="cell n">
                <div>
                  <h3>{t.uses.explain.title}</h3>
                  <p>{t.uses.explain.text}</p>
                </div>
                <div className="flowv">
                  {ORDER_PATH.map((service) => (
                    <div key={service}>{service}</div>
                  ))}
                </div>
                {more("features")}
              </div>
              <div className="cell w">
                <div>
                  <h3>{t.uses.map.title}</h3>
                  <p>{t.uses.map.text}</p>
                </div>
                <div className="mapv">
                  <EcosystemMap />
                </div>
                {more("map")}
              </div>
            </div>
            <div className="next">
              <span>{t.uses.next}</span>
              {t.uses.upcoming.map((item) => (
                <span className="badge" key={item}>
                  {item}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section id="name" className="story">
          <div className="wrap sgrid">
            <div className="box">
              <h2>{t.story.title}</h2>
              {t.story.paragraphs.map((paragraph) => (
                <p key={paragraph}>
                  <Rich text={paragraph} />
                </p>
              ))}
            </div>
            <StoryArt />
          </div>
        </section>

        <section id="faq">
          <div className="wrap faq">
            <h2 className="fade">{t.faq.title}</h2>
            <div>
              {t.faq.items.map((item) => (
                <details key={item.question} open>
                  <summary>{item.question}</summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="join" className="cta">
          <div className="wrap">
            <Logo size={96} className="bigk" />
            <h2 className="fade">{t.join.title}</h2>
            <p className="lead">{t.join.lead}</p>
            <WaitlistForm locale={locale} source="footer" text={t.join} />
            <p className="alt">
              <a href={demoIn(locale)}>{t.join.alternative}</a>
            </p>
          </div>
        </section>
      </main>
      <Footer locale={locale} />
      <Effects />
    </>
  );
}
