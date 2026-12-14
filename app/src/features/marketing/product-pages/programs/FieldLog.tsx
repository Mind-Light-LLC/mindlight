import { useEffect, useRef, useState } from 'react';

import { PhilLine, SectionHead } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import { DELIVERIES, ENROLLED, NEW_DELIVERY, SERVED_ADDED, SERVED_BEFORE } from './programsData';
import s from './programs.module.css';

/** Preview a sample field entry and its effect on the example count. */
const FieldLog = () => {
  const [previewed, setPreviewed] = useState(false);
  const [pop, setPop] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const served = previewed ? SERVED_BEFORE + SERVED_ADDED : SERVED_BEFORE;
  const logs = previewed ? [NEW_DELIVERY, ...DELIVERIES] : DELIVERIES;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const previewEntry = () => {
    setPreviewed(true);
    setPop(true);
    timer.current = setTimeout(() => setPop(false), 600);
  };

  return (
    <section
      className={`${p.section} ${p.sectionRule} ${s.interactivePreview}`}
      id="field"
      aria-labelledby="programs-field"
    >
      <SectionHead
        id="programs-field"
        eyebrow="The field, reporting itself"
        title="Log a delivery from a text or a photo out in the field."
        aside={
          <p className={p.aside}>
            See how a reviewed field report could update people-served counts. This example stays on
            this page.
          </p>
        }
      />
      <div className={s.fieldGrid}>
        <div className={p.stack} style={{ gap: 14 }}>
          <div className={p.caps}>Text from a driver · Route B</div>
          <p className={s.bubble}>
            Done with Route B. 42 meals dropped at the Elm Street stop, 3 no-shows, gave those to
            the shelter. Photo attached.
          </p>
          <div
            className={s.photo}
            role="img"
            aria-label="Illustrative placeholder for a field photo"
          />
          <div className={p.panel} style={{ boxShadow: 'none' }}>
            <PhilLine>Example entry based on the sample message.</PhilLine>
            <dl className={s.entry}>
              <div>
                <dt>Program</dt>
                <dd>After-school meals</dd>
              </div>
              <div>
                <dt>Served</dt>
                <dd>42 meals · 39 people</dd>
              </div>
              <div>
                <dt>Where</dt>
                <dd>Elm Street stop</dd>
              </div>
            </dl>
            <div className={p.row}>
              <button type="button" className={p.gold} disabled={previewed} onClick={previewEntry}>
                {previewed ? 'Example added' : 'Preview entry'}
              </button>
              <button
                type="button"
                className={p.ghost}
                onClick={() => {
                  if (timer.current) clearTimeout(timer.current);
                  setPop(false);
                  setPreviewed(false);
                }}
              >
                Reset the demo
              </button>
              <span className={p.caption} role="status">
                {previewed
                  ? 'Example added to this preview. No program record was saved.'
                  : 'Illustrative entry. This preview never writes a program record.'}
              </span>
            </div>
          </div>
        </div>
        <div className={`${p.white} ${s.counter}`}>
          <div className={s.counterCaps}>After-school meals · example week</div>
          <div className={s.kpiRow}>
            <span className={pop ? `${s.kpi} ${s.kpiPop}` : s.kpi} data-testid="served">
              {served}
            </span>
            <span className={s.kpiLabel}>people served, of {ENROLLED} enrolled</span>
          </div>
          <div className={s.track} aria-hidden="true">
            <i style={{ width: `${Math.round((100 * served) / ENROLLED)}%` }} />
          </div>
          <div className={p.caps} style={{ marginTop: 6 }}>
            Example deliveries
          </div>
          <ul className={s.logs}>
            {logs.map((l) => (
              <li key={l.id} className={l.id === NEW_DELIVERY.id ? `${s.log} ${s.logNew}` : s.log}>
                <span className={s.logDot} aria-hidden="true" />
                <span className={s.logText}>{l.text}</span>
                <span className={p.caption}>
                  {l.who} · {l.when}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default FieldLog;
