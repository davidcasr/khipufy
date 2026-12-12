import type { Dictionary } from "@/i18n";
import type { Access, Graph } from "@/lib/workspace";

type Text = Dictionary["app"]["graph"];

function Services({ list, text }: { list: Access[]; text: Text }) {
  if (list.length === 0) return <span className="muted">–</span>;
  return (
    <ul className="chips">
      {list.map(({ service, direct }) => (
        <li key={service} className="chip">
          {direct && <span className="dot warning" />}
          {service}
          {direct && <span className="sr-only"> ({text.direct})</span>}
        </li>
      ))}
    </ul>
  );
}

export function GraphOverview({ graph, text }: { graph: Graph; text: Text }) {
  const { counts, tables } = graph;
  if (counts.service === 0) return <p className="muted">{text.empty}</p>;
  const stats = [
    [text.services, counts.service],
    [text.tables, counts.table],
    [text.topics, counts.topic],
    [text.externals, counts.external],
    [text.people, counts.person],
  ];
  return (
    <>
      <dl className="stats">
        {stats.map(([label, value]) => (
          <div key={label} className="card">
            <dt className="label">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <section className="stack">
        <div>
          <h2>{text.accessTitle}</h2>
          <p className="muted">{tables.length > 0 ? text.accessLead : text.noTables}</p>
        </div>
        {tables.length > 0 && (
          <div className="card table">
            <table>
              <thead>
                <tr>
                  <th>{text.table}</th>
                  <th>{text.owner}</th>
                  <th>{text.writes}</th>
                  <th>{text.reads}</th>
                </tr>
              </thead>
              <tbody>
                {tables.map((row) => (
                  <tr key={row.name}>
                    <td className="mono">{row.name}</td>
                    <td className="mono">
                      {row.owner ?? (
                        <span className="status">
                          <span className="dot info" />
                          {text.unknownOwner}
                        </span>
                      )}
                    </td>
                    <td>
                      <Services list={row.writes} text={text} />
                    </td>
                    <td>
                      <Services list={row.reads} text={text} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
