"use client";

import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n";

type Text = Dictionary["how"];

const GITHUB_MARK =
  "M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.4 11.4 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z";

function Connect({ text }: { text: Text["visuals"] }) {
  return (
    <div className="vc">
      <div className="row">
        <div className="org-row">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="var(--text)" aria-hidden="true">
            <path d={GITHUB_MARK} />
          </svg>
          <div>
            <b>github.com/acme</b>
            <div className="mute small">128 {text.repositories}</div>
          </div>
        </div>
        <span className="badge ok">{text.readOnly}</span>
      </div>
      <div className="bar">
        <i />
      </div>
      <div className="mute mono count">{text.importing} 92 / 128</div>
    </div>
  );
}

function Scan({ text }: { text: Text["visuals"] }) {
  return (
    <div className="vc">
      <pre>
        <span className="c">{"// legacy-erp/src/dao/CustomerDao.java"}</span>
        {"\nString q = "}
        <mark>{'"SELECT * FROM customers'}</mark>
        {'\n  WHERE id = ?";\n'}
        <span className="c"># billing-api/app/clients.py</span>
        {"\n"}
        <mark>requests.post(PAYMENTS_URL</mark>
        {' + "/charge")'}
      </pre>
      <div className="tags">
        <span className="badge">SQL → customers</span>
        <span className="badge">HTTP → payments-svc</span>
        <span className="badge ok">{text.confidence} 0.94</span>
      </div>
    </div>
  );
}

function Graph({ text }: { text: Text["visuals"] }) {
  return (
    <svg viewBox="0 0 360 220" className="mini-graph" aria-hidden="true">
      <path
        d="M60 50L180 110L300 50M180 110L120 180M180 110L250 180M60 50L120 180"
        stroke="var(--border-strong)"
        strokeWidth="1.2"
        fill="none"
      />
      <g fill="var(--bg)" stroke="var(--text)" strokeWidth="1.5">
        <circle cx="60" cy="50" r="10" />
        <circle cx="300" cy="50" r="10" />
        <circle cx="120" cy="180" r="10" />
      </g>
      <rect x="168" y="98" width="24" height="24" rx="5" fill="var(--text)" />
      <circle cx="250" cy="180" r="12" fill="var(--text)" />
      <g textAnchor="middle">
        <text x="60" y="30">billing-api</text>
        <text x="300" y="30">crm-sync</text>
        <text x="180" y="145">customers</text>
        <text x="120" y="208">{text.invoicing}</text>
        <text x="250" y="210">Marta R.</text>
      </g>
    </svg>
  );
}

function Ask({ text }: { text: Text["visuals"] }) {
  return (
    <div className="vc stack">
      <div className="ask end">{text.question}</div>
      <div>
        <b>Diego C.</b> <span className="mute">{text.answer}</span>
      </div>
      <div className="ppl">
        <span className="pc">
          <span className="av">DC</span>Diego C.
        </span>
        <span className="pc">
          <span className="av">JP</span>Julián P.
        </span>
      </div>
    </div>
  );
}

function Rescan({ text }: { text: Text["visuals"] }) {
  return (
    <div className="vc mono stack small">
      <div className="row">
        <b>merge #482 → main</b>
        <span className="mute">crm-sync</span>
      </div>
      <div className="mute">{text.rescanning}</div>
      <div className="plus">+ crm-sync → orders ({text.read})</div>
      <div className="minus">− crm-sync → legacy-erp</div>
      <div className="badge ok start">{text.upToDate}</div>
    </div>
  );
}

const VISUALS = [Connect, Scan, Graph, Ask, Rescan];

export function Steps({ text }: { text: Text }) {
  const list = useRef<HTMLOListElement>(null);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    // The step that crosses the middle of the screen drives the fixed panel.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    list.current?.querySelectorAll("li").forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="steps">
      <ol ref={list}>
        {text.steps.map((step, i) => {
          const Visual = VISUALS[i];
          return (
            <li key={step.title} data-step={i} className={`st${i === current ? " act" : ""}`}>
              <span className="n" aria-hidden="true">
                0{i + 1}
              </span>
              <h3>
                {step.title}
                {i === 4 && <span className="soon">{text.soon}</span>}
              </h3>
              <p>{step.text}</p>
              <div className="vis">
                <Visual text={text.visuals} />
              </div>
            </li>
          );
        })}
      </ol>
      <div>
        <div className="sticky" aria-hidden="true">
          {VISUALS.map((Visual, i) => (
            <div key={i} className={`v${i === current ? " act" : ""}`}>
              <Visual text={text.visuals} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
