import { getText } from "@/i18n/request";
import { demoUrl } from "@/lib/site";
import { Header } from "./header";

type Props = { title: string; lead?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode };

export async function AuthPage({ title, lead, footer, children }: Props) {
  const { auth } = await getText();
  return (
    <div className="page">
      <Header />
      <main className="centered">
        <div className="card auth">
          <h1>{title}</h1>
          {lead && <p className="muted">{lead}</p>}
          {children}
          {footer && <p className="hint">{footer}</p>}
        </div>
        <a className="hint" href={demoUrl}>
          {auth.demo}
        </a>
      </main>
    </div>
  );
}
