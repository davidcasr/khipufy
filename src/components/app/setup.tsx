import { signOut } from "@/app/actions/auth";
import { getText } from "@/i18n/request";
import { Header } from "./header";

export async function SignOut() {
  const { app } = await getText();
  return (
    <form action={signOut}>
      <button className="btn small">{app.signOut}</button>
    </form>
  );
}

/** Frame of the setup pages, with the four steps on top. */
export async function Setup({ step, children }: { step: number; children: React.ReactNode }) {
  const { app } = await getText();
  return (
    <div className="page">
      <Header>
        <SignOut />
      </Header>
      <ol className="progress" aria-label={app.stepsLabel}>
        {app.steps.map((label, i) => (
          <li key={label} aria-current={i === step ? "step" : undefined} className={i < step ? "done" : undefined}>
            <span aria-hidden="true">{i < step ? "✓" : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <main className="setup">{children}</main>
    </div>
  );
}
