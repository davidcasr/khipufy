import { getText } from "@/i18n/request";
import { demoUrl } from "@/lib/site";
import { Header } from "./header";
import { Khipu, type KhipuCord } from "./ui";

type Props = { title: string; lead?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode };

/** Only a drawing: it shows what a scanned company looks like. */
const SAMPLE: KhipuCord[] = [4, 2, 5, 3, 1, 4, 3, 2, 5].map((knots) => ({ name: "", state: "ready", knots }));

/** Account pages: the form on the left and a khipu with the promise of the product on the right. */
export async function AuthPage({ title, lead, footer, children }: Props) {
  const { auth, meta, hero } = await getText();
  return (
    <div className="page">
      <Header />
      <div className="auth-layout">
        <main className="auth">
          <h1>{title}</h1>
          {lead && <p className="muted">{lead}</p>}
          {children}
          {footer && <p className="hint">{footer}</p>}
          <a className="hint" href={demoUrl}>
            {auth.demo}
          </a>
        </main>
        <aside className="card">
          <Khipu cords={SAMPLE} label={hero.figure} />
          <p className="lead">{meta.description}</p>
        </aside>
      </div>
    </div>
  );
}
