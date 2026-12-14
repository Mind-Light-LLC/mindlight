import { useState } from 'react';

import { SectionHead } from '../shared/ProductPageFrame';
import { ChevronIcon, SearchIcon } from './donorIcons';
import p from '../shared/productPage.module.css';
import {
  DONORS,
  TIMELINE_FILTERS,
  YEARS,
  eventMatches,
  initials,
  matchesQuery,
  type EventKind,
  type TimelineFilter,
} from './donorsData';
import s from './donors.module.css';

const KIND_CLASS: Record<EventKind, string> = {
  Gift: s.kindGift,
  Task: s.kindTask,
  Note: s.kindNote,
  Call: s.kindCall,
  Meeting: s.kindCall,
  Email: s.kindNote,
  Letter: s.kindNote,
};

/** Section 2: search the directory, open a donor, read the whole record. */
const DonorDirectory = () => {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(DONORS[0].id);
  const [filter, setFilter] = useState<TimelineFilter>('All');
  const rows = DONORS.filter((d) => matchesQuery(d, q));
  const donor = DONORS.find((d) => d.id === picked) ?? DONORS[0];
  const max = Math.max(1, ...donor.byYear);
  const events = donor.timeline.filter((e) => eventMatches(e, filter));

  return (
    <section className={`${p.section} ${p.sectionRule}`} aria-labelledby="donors-directory">
      <SectionHead
        id="donors-directory"
        eyebrow="Giving history included"
        title="See the relationship, not just the last gift."
        aside={
          <p className={p.aside}>
            Search the directory, open a donor, and the whole record is there: every gift, note,
            call and follow-up. Try it.
          </p>
        }
      />
      <div className={s.dirGrid}>
        <div className={p.stack}>
          <div className={s.dirHead}>
            <h3 className={s.dirTitle}>Donor Directory</h3>
            <span className={p.caption}>{rows.length} example donors</span>
          </div>
          <label className={s.search}>
            <SearchIcon size={14} />
            <span className={s.srOnly}>Search donors</span>
            <input
              type="search"
              value={q}
              placeholder="Search donors by name, email, or campaign..."
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <div className={s.cols} aria-hidden="true">
            <span>Donor</span>
            <span>Last gift</span>
            <span>Total given</span>
          </div>
          <div className={s.rows}>
            {rows.map((d) => {
              const on = d.id === picked;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={on}
                  className={on ? `${s.rowBtn} ${s.rowOn}` : s.rowBtn}
                  onClick={() => {
                    setPicked(d.id);
                    setFilter('All');
                  }}
                >
                  <span className={s.rowDonor}>
                    <span className={s.avatar} aria-hidden="true">
                      {initials(d.name)}
                    </span>
                    <span className={s.rowText}>
                      <span className={s.rowName}>{d.name}</span>
                      <span className={p.caption}>{d.email}</span>
                    </span>
                  </span>
                  <span>{d.last}</span>
                  <b>{d.total}</b>
                  <ChevronIcon className={s.chev} />
                </button>
              );
            })}
            {rows.length === 0 && (
              <p className={s.empty}>No donor matches that. Try a name, an email, or a campaign.</p>
            )}
          </div>
          <div className={p.row}>
            <button type="button" className={p.ghost} disabled>
              Group households
            </button>
            <button type="button" className={s.rose} disabled>
              Import Donor List
            </button>
          </div>
        </div>

        <div className={`${p.white} ${s.sheet}`} aria-live="polite" data-testid="donor-sheet">
          <span className={p.caption}>Back to donors</span>
          <div className={s.identity}>
            <span className={`${s.avatar} ${s.avatarLg}`} aria-hidden="true">
              {initials(donor.name)}
            </span>
            <div>
              <h3 className={s.sheetName}>{donor.name}</h3>
              <p className={p.caption}>
                {donor.email} · donor since {donor.since}
              </p>
            </div>
          </div>
          <div className={s.signals} style={{ background: 'none', border: 0, padding: '12px 0' }}>
            <span className={s.signal}>
              <b>{donor.total}</b> total
            </span>
            <span className={s.signal}>
              <b>{donor.gifts}</b> gifts
            </span>
            <span className={s.signal}>
              <b>{donor.last}</b> last gift
            </span>
          </div>
          <div className={p.caps}>Gifts by year</div>
          <div className={s.bars} role="img" aria-label={`Gifts by year for ${donor.name}`}>
            {donor.byYear.map((v, i) => (
              <div key={YEARS[i]} className={s.bar} title={`${YEARS[i]}: $${v.toLocaleString()}`}>
                <i style={{ height: `${Math.max(3, Math.round((90 * v) / max))}px` }} />
                <span>{YEARS[i]}</span>
              </div>
            ))}
          </div>
          <div className={p.row} role="group" aria-label="Filter the timeline">
            {TIMELINE_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={f === filter}
                className={f === filter ? `${p.pill} ${p.pillOn}` : p.pill}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
          <ul className={s.timeline}>
            {events.map((e) => (
              <li key={e.text} className={s.event}>
                <span className={`${s.kind} ${KIND_CLASS[e.kind]}`} aria-hidden="true" />
                <span>
                  <span className={s.eventText}>{e.text}</span>
                  <span className={p.caption}>
                    {e.kind} · {e.when}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className={p.ghost} style={{ alignSelf: 'flex-start' }} disabled>
            Deepen this brief with Phil
          </button>
        </div>
      </div>
    </section>
  );
};

export default DonorDirectory;
