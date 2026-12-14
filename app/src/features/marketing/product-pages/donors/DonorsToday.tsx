import { useState } from 'react';

import { PhilLine, WorkspaceTitle } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import { WORKLIST, initials } from './donorsData';
import s from './donors.module.css';

const TABS = ['Today', 'People', 'Outreach', 'Reports'];

/** The hero replica: the Donors workspace on its Today tab, with the worklist. */
const DonorsToday = () => {
  const [group, setGroup] = useState(0);
  const active = WORKLIST[group];

  return (
    <div className={p.panel} aria-label="Donors workspace, illustrative">
      <WorkspaceTitle name="Donors" subtitle="Relationships, giving history, and stewardship." />
      <div className={p.tabs} aria-label="Example workspace tabs">
        {TABS.map((t) => (
          <span key={t} className={t === 'Today' ? `${p.tab} ${p.tabOn}` : p.tab}>
            {t}
          </span>
        ))}
      </div>
      <div className={s.signals}>
        <span className={s.signal}>
          <b>4,168</b> donors
        </span>
        <span className={s.signal}>
          <b>$137K</b> given in total
        </span>
        <span className={s.signal}>
          <b>61%</b> retention in 2026
        </span>
      </div>
      <p className={s.headline}>6 people need you this week, and 2 of them are close to lapsing.</p>
      <div className={p.row}>
        <button type="button" className={p.gold} disabled>
          Upload donation records
        </button>
        <button type="button" className={p.ghost} disabled>
          Add a donor by hand
        </button>
        <button type="button" className={p.ghost} disabled>
          Ask Phil what stands out
        </button>
      </div>
      <div className={p.row} role="group" aria-label="Worklist">
        {WORKLIST.map((g, i) => (
          <button
            key={g.label}
            type="button"
            aria-pressed={i === group}
            className={i === group ? `${p.pill} ${p.pillOn}` : p.pill}
            onClick={() => setGroup(i)}
          >
            {g.label} · {g.items.length}
          </button>
        ))}
      </div>
      <div className={s.worklist}>
        {active.items.map((item, i) => (
          <article
            key={item.name}
            className={`${p.card} ${p.rise} ${s.workCard}`}
            style={{ animationDelay: `${i * 60}ms` }}
            aria-label={item.name}
          >
            <span className={s.avatar} aria-hidden="true">
              {initials(item.name)}
            </span>
            <span className={s.workText}>
              <span className={s.workName}>{item.name}</span>
              <span className={p.caption}>{item.why}</span>
            </span>
            <span className={s.drafted}>Phil drafted this</span>
            <button type="button" className={p.accentBtn} disabled>
              {active.action}
            </button>
          </article>
        ))}
      </div>
      <PhilLine>Each draft waits on a card. Nothing is sent until you say yes.</PhilLine>
    </div>
  );
};

export default DonorsToday;
