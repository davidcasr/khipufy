import Link from "next/link";
import { format, type Dictionary, type Locale } from "@/i18n";
import { formatDate } from "@/lib/dates";
import type { Expert, ExpertTarget, Risk, RiskRow } from "@/lib/graph";

type Text = Dictionary["app"]["experts"];

const RISK_DOT: Record<Risk, string> = { high: "danger", medium: "warning", low: "success" };
const GROUPS = ["service", "repo", "feature", "domain"] as const;

function Picker({ targets, selected, text }: { targets: ExpertTarget[]; selected?: string; text: Text }) {
  return (
    // A plain GET form: works without JavaScript and the URL can be shared.
    <form className="picker" method="get">
      <div className="field">
        <label htmlFor="expert-node" className="label">
          {text.pick}
        </label>
        <select id="expert-node" name="node" className="input" defaultValue={selected ?? ""} required>
          <option value="" disabled>
            {text.pick}
          </option>
          {GROUPS.map((group) => {
            const list = targets.filter((t) => t.kind === group);
            if (list.length === 0) return null;
            return (
              <optgroup key={group} label={text.groups[group]}>
                {list.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      </div>
      <button className="btn primary">{text.submit}</button>
    </form>
  );
}

function Experts({ name, experts, text, locale }: { name: string; experts: Expert[]; text: Text; locale: Locale }) {
  if (experts.length === 0) return <p className="muted">{format(text.noPeople, { name })}</p>;
  const showVia = experts.some((e) => e.via.length > 1 || e.via[0] !== name);
  return (
    <section className="stack">
      <h2>{format(text.resultTitle, { name })}</h2>
      <div className="card table">
        <table>
          <thead>
            <tr>
              <th>{text.person}</th>
              <th>{text.score}</th>
              <th>{text.commits}</th>
              <th>{text.reviews}</th>
              <th>{text.lastActivity}</th>
              {showVia && <th>{text.through}</th>}
            </tr>
          </thead>
          <tbody>
            {experts.map((e) => (
              <tr key={e.id}>
                <td>
                  <span className="status">
                    {!e.active && <span className="dot warning" />}
                    {e.name}
                    {!e.active && <span className="hint">{text.inactive}</span>}
                  </span>
                </td>
                <td className="mono">{e.score.toFixed(1)}</td>
                <td className="mono">{e.commits}</td>
                <td className="mono">{e.reviews}</td>
                <td className="mono">{formatDate(e.lastAt, locale)}</td>
                {showVia && <td className="mono">{e.via.join(", ")}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RiskMap({ rows, text, locale }: { rows: RiskRow[]; text: Text; locale: Locale }) {
  const count = (risk: Risk) => rows.filter((r) => r.risk === risk).length;
  return (
    <section className="stack">
      <div>
        <h2>{text.riskTitle}</h2>
        <p className="muted">
          {text.riskLead}{" "}
          {rows.length > 0 && format(text.riskSummary, { high: count("high"), medium: count("medium"), total: rows.length })}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="muted">{text.riskNone}</p>
      ) : (
        <div className="card table">
          <table>
            <thead>
              <tr>
                <th>{text.part}</th>
                <th>{text.risk}</th>
                <th>
                  <abbr title={text.busFactorHint}>{text.busFactor}</abbr>
                </th>
                <th>{text.mainAuthor}</th>
                <th>{text.lastActivity}</th>
                <th>{text.people}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link className="mono" href={`?node=${r.id}`}>
                      {r.name}
                    </Link>
                    <span className="hint"> · {text.layers[r.layer as keyof Text["layers"]] ?? r.layer}</span>
                  </td>
                  <td>
                    <span className="status" title={text.reasons[r.risk]}>
                      <span className={`dot ${RISK_DOT[r.risk]}`} />
                      {text.risks[r.risk]}
                    </span>
                    <span className="sr-only">: {text.reasons[r.risk]}</span>
                  </td>
                  <td className="mono">{r.busFactor ?? "–"}</td>
                  <td>
                    {r.mainPerson ?? "–"}
                    {r.mainPerson && !r.mainActive && <span className="hint"> · {text.gone}</span>}
                  </td>
                  <td className="mono">{formatDate(r.lastActivity, locale, "–")}</td>
                  <td className="mono">{r.people}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ExpertsView({
  targets,
  selected,
  experts,
  risk,
  text,
  locale,
}: {
  targets: ExpertTarget[];
  selected?: ExpertTarget;
  experts: Expert[];
  risk: RiskRow[];
  text: Text;
  locale: Locale;
}) {
  return (
    <>
      <section className="stack">
        <Picker targets={targets} selected={selected?.id} text={text} />
        {selected ? (
          <Experts name={selected.name} experts={experts} text={text} locale={locale} />
        ) : (
          <p className="muted">{text.none}</p>
        )}
      </section>
      <RiskMap rows={risk} text={text} locale={locale} />
    </>
  );
}
