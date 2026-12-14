import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { SectionHead } from '../shared/ProductPageFrame';
import { ArrowLeftIcon, ArrowRightIcon } from '../shared/icons';
import p from '../shared/productPage.module.css';
import { DEADLINES, STAGE_NAMES, TIMELINE_TODAY, type Deadline } from './grantsData';
import s from './grantsDetails.module.css';

const DAY = 86_400_000;
const parse = (iso: string) => new Date(`${iso}T12:00:00Z`);
const fmt = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthName = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

interface Placed extends Deadline {
  pct: number;
  days: number;
}

/** A three-month window around today; `shift` moves it a month at a time. */
function useWindow(shift: number) {
  return useMemo(() => {
    const today = parse(TIMELINE_TODAY);
    const start = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1 + shift, 1, 12),
    );
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 3, 1, 12));
    const span = end.getTime() - start.getTime();
    const pctOf = (d: Date) => ((d.getTime() - start.getTime()) / span) * 100;
    const months = [0, 1, 2].map((m) =>
      monthName(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m, 1))),
    );
    const placed: Placed[] = DEADLINES.map((d) => {
      const date = parse(d.date);
      return { ...d, pct: pctOf(date), days: Math.round((date.getTime() - today.getTime()) / DAY) };
    }).filter((d) => d.pct >= 0 && d.pct < 100);
    const dateAt = (pct: number) => fmt(new Date(start.getTime() + (span * pct) / 100));
    return { months, placed, todayPct: pctOf(today), dateAt };
  }, [shift]);
}

const relative = (days: number) =>
  days === 0 ? 'today' : days > 0 ? `in ${days} days` : `${-days} days ago`;

/** Section 3: the deadline timeline. Hover the track for the date under the
 * pointer, hover or focus a marker for the grant, click it for the next move. */
const DeadlineTimeline = () => {
  const [shift, setShift] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [ghost, setGhost] = useState<number | null>(null);
  const { months, placed, todayPct, dateAt } = useWindow(shift);
  const detail = placed.find((d) => d.id === picked) ?? null;

  const onTrackMove = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const pct = ((e.clientX - box.left) / box.width) * 100;
    if (!Number.isFinite(pct)) return;
    setGhost(Math.max(0, Math.min(100, pct)));
  };
  // Left and right arrows walk the markers in date order.
  const onMarkerKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = placed[(index + dir + placed.length) % placed.length];
    document.getElementById(`deadline-${next.id}`)?.focus();
  };

  return (
    <section
      className={`${p.section} ${p.sectionRule} ${s.interactivePreview}`}
      aria-labelledby="grants-deadlines"
    >
      <SectionHead
        id="grants-deadlines"
        eyebrow="Track deadlines"
        title="One timeline for every award, deadline, and requirement."
        aside={
          <div className={p.row} role="group" aria-label="Move the window">
            <button
              type="button"
              className={p.pill}
              disabled={shift === -1}
              onClick={() => setShift((v) => Math.max(-1, v - 1))}
            >
              <ArrowLeftIcon size={12} /> Earlier months
            </button>
            <button type="button" className={`${p.pill} ${p.pillOn}`} onClick={() => setShift(0)}>
              Reset example window
            </button>
            <button
              type="button"
              className={p.pill}
              disabled={shift === 1}
              onClick={() => setShift((v) => Math.min(1, v + 1))}
            >
              Later months <ArrowRightIcon size={12} />
            </button>
          </div>
        }
      />
      <p className={p.caption}>
        Example timeline as of September 24, 2026. No live grant deadlines are shown.
      </p>
      <div className={`${p.white} ${s.timeline}`}>
        <div className={s.months} aria-hidden="true">
          {months.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
        <div
          className={s.track}
          role="group"
          aria-label={`Deadlines, ${months[0]} to ${months[2]}`}
          onPointerMove={onTrackMove}
          onPointerLeave={() => setGhost(null)}
        >
          {todayPct >= 0 && todayPct <= 100 && (
            <div className={s.today} style={{ left: `${todayPct}%` }} data-testid="timeline-today">
              <span>example day</span>
            </div>
          )}
          {ghost !== null && hover === null && (
            <div className={s.ghost} style={{ left: `${ghost}%` }} aria-hidden="true">
              {dateAt(ghost)}
            </div>
          )}
          {placed.map((d, i) => {
            const lit = hover === d.id || picked === d.id;
            return (
              <button
                key={d.id}
                id={`deadline-${d.id}`}
                type="button"
                className={lit ? `${s.marker} ${s.markerOn}` : s.marker}
                style={{ left: `${d.pct}%` }}
                aria-label={`${d.grant}, ${STAGE_NAMES[d.stage]}, ${fmt(parse(d.date))}`}
                aria-pressed={picked === d.id}
                onMouseEnter={() => setHover(d.id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(d.id)}
                onBlur={() => setHover(null)}
                onClick={() => setPicked((cur) => (cur === d.id ? null : d.id))}
                onKeyDown={(e) => onMarkerKey(e, i)}
              >
                <span className={s.markerDot}>{d.stage}</span>
                {lit && (
                  <span
                    className={s.tip}
                    role="tooltip"
                    style={
                      d.pct > 65
                        ? { left: 'auto', right: 0, transform: 'none' }
                        : d.pct < 35
                          ? { left: 0, transform: 'none' }
                          : undefined
                    }
                  >
                    <b>{d.grant}</b>
                    {STAGE_NAMES[d.stage]}, {fmt(parse(d.date))}, {relative(d.days)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className={s.legend}>
          <span>
            <b>R</b> internal review
          </span>
          <span>
            <b>G</b> green light
          </span>
          <span>
            <b>S</b> submit
          </span>
          <span className={p.caption}>
            Hover for a date. Select a marker or use arrow keys for the next example step.
          </span>
        </div>
        {detail && (
          <div className={`${s.detail} ${p.rise}`} aria-live="polite" data-testid="timeline-detail">
            <div>
              <div className={p.caps}>{STAGE_NAMES[detail.stage]}</div>
              <h3 className={s.detailName}>{detail.grant}</h3>
              <p className={p.caption}>
                {fmt(parse(detail.date))}, {relative(detail.days)}.
              </p>
            </div>
            <p className={p.caption}>Next example step: {detail.next}</p>
          </div>
        )}
      </div>
    </section>
  );
};

export default DeadlineTimeline;
