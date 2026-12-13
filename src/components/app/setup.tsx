import { signOut } from "@/app/actions/auth";
import { format } from "@/i18n";
import { getText } from "@/i18n/request";
import { getGraph } from "@/lib/graph";
import { getScope } from "@/lib/scope";
import { getWorkspace } from "@/lib/workspace";
import { Header } from "./header";
import { Icon, Khipu } from "./ui";

export async function SignOut() {
  const { app } = await getText();
  return (
    <form action={signOut}>
      <button className="btn">{app.signOut}</button>
    </form>
  );
}

type Props = { step: number; children: React.ReactNode };

/** Frame of the setup pages: the four steps on top and, on the side, the khipu as it grows. */
export async function Setup({ step, children }: Props) {
  const [{ app }, workspace] = await Promise.all([getText(), getWorkspace()]);
  const repos = workspace?.repos ?? [];
  const ready = repos.filter((repo) => repo.status === "ready").length;
  // A knot per thing found in the repo. Before the first scan there is nothing to count.
  const found = ready > 0 ? [...(await getGraph(await getScope(false))).nodes.values()] : [];
  const t = app.khipu;
  return (
    <div className="page">
      <Header>
        <SignOut />
      </Header>
      <ol className="progress" aria-label={app.stepsLabel}>
        {app.steps.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className={i < step ? "done" : undefined}>
            <span aria-hidden="true">{i < step ? <Icon name="check" /> : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="setup">
        <main className="stack">{children}</main>
        <aside className="card pad">
          <h2 className="label">{repos.length === 0 ? t.empty : ready < repos.length ? t.growing : t.ready}</h2>
          <Khipu
            label={format(t.label, { count: repos.length })}
            cords={repos.map((repo) => ({
              name: repo.name,
              state: repo.status === "ready" ? "ready" : repo.status === "scanning" ? "busy" : "empty",
              knots: found.filter((node) => node.repoId === repo.id).length,
            }))}
          />
          <p className="hint">{t.text}</p>
        </aside>
      </div>
    </div>
  );
}
