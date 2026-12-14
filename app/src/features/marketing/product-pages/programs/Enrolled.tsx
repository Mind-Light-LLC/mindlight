import { useState } from 'react';

import { SectionHead } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import { BENEFICIARIES, PROGRAMS, type EnrollmentStatus } from './programsData';
import s from './programs.module.css';

const STATUS: Record<EnrollmentStatus, string> = {
  Active: s.badgeGood,
  Waitlist: s.badgeInfo,
  Paused: s.badgeAmber,
};
const RING = 377; // circumference of the r=60 ring

/** Section 3: everyone enrolled, filtered by program, with the active share. */
const Enrolled = () => {
  const [program, setProgram] = useState('all');
  const people = BENEFICIARIES.filter((b) => program === 'all' || b.program === program);
  const active = people.filter((b) => b.status === 'Active').length;
  const name = PROGRAMS.find((x) => x.id === program)?.name ?? 'All programs';

  return (
    <section
      className={`${p.section} ${p.sectionRule} ${s.interactivePreview}`}
      aria-labelledby="programs-enrolled"
    >
      <SectionHead
        id="programs-enrolled"
        eyebrow="Who each one serves"
        title="Every person enrolled, by program, with a number you can stand behind."
        aside={
          <div className={p.row} role="group" aria-label="Program">
            <span className={p.caption}>Program:</span>
            {[{ id: 'all', name: 'All' }, ...PROGRAMS].map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={x.id === program}
                className={x.id === program ? `${p.pill} ${p.pillOn}` : p.pill}
                onClick={() => setProgram(x.id)}
              >
                {x.name}
              </button>
            ))}
          </div>
        }
      />
      <div className={s.enrolledGrid}>
        <div className={`${p.white} ${s.tableWrap}`}>
          <table className={s.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Location</th>
                <th>Status</th>
                <th>Enrolled</th>
              </tr>
            </thead>
            <tbody>
              {people.map((b) => (
                <tr key={b.name}>
                  <td className={s.cellName}>{b.name}</td>
                  <td className={s.cellMuted}>{b.email}</td>
                  <td>{b.phone}</td>
                  <td>{b.location}</td>
                  <td>
                    <span className={`${p.badge} ${STATUS[b.status]}`}>{b.status}</span>
                  </td>
                  <td className={s.cellMuted}>{b.enrolled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={`${p.panel} ${s.donutCard}`}>
          <div className={p.caps}>{name}</div>
          <svg
            className={s.donut}
            width="150"
            height="150"
            viewBox="0 0 150 150"
            role="img"
            aria-label={`${active} of ${people.length} active`}
          >
            <circle cx="75" cy="75" r="60" className={s.donutTrack} />
            <circle
              cx="75"
              cy="75"
              r="60"
              className={s.donutValue}
              strokeDasharray={`${Math.round((RING * active) / Math.max(1, people.length))} ${RING}`}
              transform="rotate(-90 75 75)"
            />
            <text x="75" y="70" textAnchor="middle" className={s.donutBig}>
              {active}
            </text>
            <text x="75" y="92" textAnchor="middle" className={s.donutSmall}>
              of {people.length} active
            </text>
          </svg>
          <p className={p.caption} style={{ textAlign: 'center' }}>
            Example enrollment records. Active counts follow the selected sample program.
          </p>
          <p className={p.caption}>Example roster. No beneficiary records are imported here.</p>
        </div>
      </div>
    </section>
  );
};

export default Enrolled;
