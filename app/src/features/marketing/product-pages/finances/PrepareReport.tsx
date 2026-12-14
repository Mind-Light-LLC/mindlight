import { useEffect, useRef, useState } from 'react';

import { SectionHead } from '../shared/ProductPageFrame';
import { CheckIcon } from '../shared/icons';
import p from '../shared/productPage.module.css';
import { REPORTS, REPORT_GROUPS, REPORT_STEPS, REPORT_STEP_MS } from './financesData';
import s from './financesFlow.module.css';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Section 3: pick a report; the preparation steps run, then the preview draws. */
const PrepareReport = () => {
  const [picked, setPicked] = useState(REPORTS[0].id);
  const [phase, setPhase] = useState(REPORT_STEPS.length);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const report = REPORTS.find((r) => r.id === picked) ?? REPORTS[0];
  const ready = phase >= REPORT_STEPS.length;

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  const pick = (id: string) => {
    if (timer.current) clearInterval(timer.current);
    setPicked(id);
    if (prefersReducedMotion()) {
      setPhase(REPORT_STEPS.length);
      return;
    }
    setPhase(0);
    timer.current = setInterval(() => {
      setPhase((n) => {
        if (n + 1 >= REPORT_STEPS.length && timer.current) clearInterval(timer.current);
        return n + 1;
      });
    }, REPORT_STEP_MS);
  };

  return (
    <section
      className={`${p.section} ${p.sectionRule}`}
      id="report"
      aria-labelledby="finances-report"
    >
      <SectionHead
        id="finances-report"
        eyebrow="Ready to report"
        title="Board-ready reports on one audit-ready trail."
        aside={
          <p className={p.aside}>
            Pick a report. It is built from the same ledger the rest of the workspace reads, so the
            numbers agree with Grants, Programs and Donors.
          </p>
        }
      />
      <div className={s.reportGrid}>
        <div className={p.stack} style={{ gap: 10 }}>
          {REPORT_GROUPS.map((g) => (
            <div key={g.id} className={p.stack} style={{ gap: 10 }}>
              <div className={p.caps}>{g.label}</div>
              {REPORTS.filter((r) => r.group === g.id).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={r.id === picked}
                  className={r.id === picked ? `${s.rep} ${s.repOn}` : s.rep}
                  onClick={() => pick(r.id)}
                >
                  <span className={s.repName}>{r.name}</span>
                  <span className={p.caption}>{r.sub}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className={`${p.white} ${s.preview}`} aria-live="polite">
          <div className={s.between}>
            <div>
              <div className={s.prepCaps}>{ready ? 'Prepared' : 'Preparing'}</div>
              <h3 className={s.prepName}>{report.name}</h3>
            </div>
            <span className={`${p.badge} ${s.asOf}`}>As of Sep 24, 2026</span>
          </div>
          <ol className={s.steps}>
            {REPORT_STEPS.slice(0, phase + 1).map((st, i) => (
              <li key={st.text} className={i < phase ? s.step : `${s.step} ${s.stepWait}`}>
                <span className={s.stepMark} aria-hidden="true">
                  {i < phase && <CheckIcon size={10} width={3.5} />}
                </span>
                <span style={{ flex: 1 }}>{st.text}</span>
                <span className={p.caption}>{st.source}</span>
              </li>
            ))}
          </ol>
          {ready && (
            <>
              <div className={s.pv} data-testid="report-preview">
                <div className={p.caps}>{report.previewTitle}</div>
                {report.rows.map((row) => (
                  <div key={row.label} className={s.pvRow}>
                    <span className={s.pvLabel}>{row.label}</span>
                    <span className={s.pvTrack}>
                      <i style={{ width: `${row.width}%` }} />
                    </span>
                    <span className={s.pvValue}>{row.value}</span>
                  </div>
                ))}
                <div className={p.caption}>
                  Sources: {report.sources}. Known gaps: {report.gaps}.
                </div>
              </div>
              <div className={p.row}>
                <button type="button" className={p.gold}>
                  Share with the board
                </button>
                <button type="button" className={p.ghost}>
                  Open the audit trail
                </button>
                <span className={p.caption} style={{ marginLeft: 'auto' }}>
                  Held for you until you choose who sees it.
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
};

export default PrepareReport;
