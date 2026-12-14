import { useState } from 'react';

import { SectionHead } from '../shared/ProductPageFrame';
import { CheckIcon } from '../shared/icons';
import p from '../shared/productPage.module.css';
import { FUNDERS } from './grantsData';
import s from './grants.module.css';

const RING = 113; // circumference of the r=18 ring

/** Section 2: pick a funder, read why it fits, each reason with its source. */
const FunderFit = () => {
  const [picked, setPicked] = useState(FUNDERS[0].id);
  const funder = FUNDERS.find((f) => f.id === picked) ?? FUNDERS[0];

  return (
    <section className={`${p.section} ${p.sectionRule}`} aria-labelledby="grants-fit">
      <SectionHead
        id="grants-fit"
        eyebrow="Find funders that fit"
        title="See which funders actually fit your mission, and why."
        aside={
          <p className={p.aside}>
            Illustrative funder matches using example organizations and source labels. Pick a funder
            to explore its fit.
          </p>
        }
      />
      <div className={s.fitGrid}>
        <div className={p.stack} role="group" aria-label="Funders, by fit">
          {FUNDERS.map((f) => {
            const on = f.id === picked;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                className={on ? `${s.funder} ${s.funderOn}` : s.funder}
                onClick={() => setPicked(f.id)}
                onMouseEnter={() => setPicked(f.id)}
                onFocus={() => setPicked(f.id)}
              >
                <svg
                  className={s.ring}
                  width="44"
                  height="44"
                  viewBox="0 0 44 44"
                  aria-hidden="true"
                >
                  <circle cx="22" cy="22" r="18" className={s.ringTrack} />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    className={s.ringValue}
                    strokeDasharray={RING}
                    strokeDashoffset={Math.round(RING - (RING * f.fit) / 100)}
                  />
                </svg>
                <span className={s.funderText}>
                  <span className={s.funderName}>{f.name}</span>
                  <span className={s.funderMeta}>{f.meta}</span>
                </span>
                <span className={s.fit}>{f.fit}%</span>
              </button>
            );
          })}
        </div>
        <div className={`${p.white} ${s.why}`} aria-live="polite" data-testid="funder-why">
          <div>
            <div className={s.whyCaps}>Why it fits</div>
            <h3 className={s.whyName}>{funder.name}</h3>
            <p className={p.caption}>
              {funder.meta}. {funder.deadline}.
            </p>
          </div>
          <ul className={s.reasons}>
            {funder.reasons.map((r, i) => (
              <li key={r.text} className={s.reason} style={{ animationDelay: `${i * 80}ms` }}>
                <span className={s.reasonMark}>
                  <CheckIcon size={12} width={3} />
                </span>
                <span className={s.reasonText}>{r.text}</span>
                <span className={p.chip}>{r.source}</span>
              </li>
            ))}
          </ul>
          <p className={p.caption}>Example fit only. No grant record is added from this preview.</p>
        </div>
      </div>
    </section>
  );
};

export default FunderFit;
