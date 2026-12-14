import { useState } from 'react';

import { MONDAY_BEFORE, MONDAY_READY, MONDAY_START, mondayClip } from './sectionData';
import { SparkIcon } from './icons';
import page from './meetPhil.module.css';
import s from './monday.module.css';

/** Section 3: the same Monday morning, with a slider between before and after. */
const MondayCompare = () => {
  const [v, setV] = useState(MONDAY_START);

  return (
    <section className={page.section} aria-labelledby="meet-phil-monday">
      <div className={s.head}>
        <div className={page.stack} style={{ maxWidth: 700 }}>
          <div className={page.eyebrow}>Why it matters</div>
          <h2 id="meet-phil-monday" className={page.h2}>
            The same Monday morning, before and after Phil.
          </h2>
        </div>
        <label className={s.slider}>
          Drag to compare
          <input
            type="range"
            min={0}
            max={100}
            value={v}
            onChange={(e) => setV(Number(e.target.value))}
            aria-valuetext={`${v}% without Phil, ${100 - v}% with Phil`}
          />
        </label>
      </div>

      <div className={s.stage}>
        <div className={s.layer}>
          <div className={s.label}>Without Phil</div>
          <div className={s.notes}>
            {MONDAY_BEFORE.map((n) => (
              <div
                key={n.text}
                className={n.sticky ? `${s.note} ${s.sticky}` : s.note}
                style={{ transform: `rotate(${n.tilt}deg)` }}
              >
                {n.label && <b className={n.alert ? s.alert : undefined}>{n.label}</b>}
                {n.text}
              </div>
            ))}
          </div>
        </div>

        <div className={s.after} style={{ clipPath: mondayClip(v) }} data-testid="monday-with">
          <div className={s.afterInner}>
            <div className={s.withHead}>
              <SparkIcon size={14} />
              With Phil
            </div>
            <div className={s.greeting}>
              Good morning. Five things are ready for you, three need a yes today.
            </div>
            <ul className={s.ready}>
              {MONDAY_READY.map((r) => (
                <li key={r.text}>
                  <span className={page.dot} style={{ background: r.accent }} aria-hidden="true" />
                  <span>{r.text}</span>
                  <span className={r.ask ? `${s.pill} ${s.pillAsk}` : s.pill}>{r.state}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={s.line} style={{ left: `${v}%` }} aria-hidden="true" />
      </div>

      <div className={page.caption}>Illustrative workspace. Names and figures are examples.</div>
    </section>
  );
};

export default MondayCompare;
