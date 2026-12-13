import { getText } from "@/i18n/request";

/** Shape of a screen while its part of the graph is read. */
export async function Loading() {
  const { app } = await getText();
  return (
    <div className="stack skeleton" role="status">
      <p className="sr-only">{app.common.loading}</p>
      <span className="line title" />
      <span className="line" />
      <span className="card" />
      <span className="card tall" />
    </div>
  );
}
