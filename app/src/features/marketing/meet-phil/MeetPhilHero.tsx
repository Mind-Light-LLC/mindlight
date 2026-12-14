import type { KeyboardEvent } from 'react';

import { PHIL_AREAS } from './playgroundData';
import { findArea, usePhilRun } from './usePhilRun';
import PhilChatPanel from './PhilChatPanel';
import { ArrowIcon } from './icons';
import page from './meetPhil.module.css';
import s from './playground.module.css';

const QUESTIONS_ID = 'meet-phil-questions';
const tabId = (id: string) => `meet-phil-area-${id}`;

/** Section 1: the hero and the "Ask Phil" playground. */
const MeetPhilHero = () => {
  const { state, pickArea, pickQuestion, approve, edit } = usePhilRun('grants');
  const area = findArea(state.area);

  // Left and right arrows move between areas, as a tablist should.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const count = PHIL_AREAS.length;
    const next =
      PHIL_AREAS[(PHIL_AREAS.findIndex((a) => a.id === state.area) + dir + count) % count];
    pickArea(next.id);
    document.getElementById(tabId(next.id))?.focus();
  };

  return (
    <section
      className={`${page.section} ${page.sectionFirst} ${s.hero}`}
      aria-labelledby="meet-phil-title"
    >
      <div className={s.intro}>
        <div className={page.eyebrow}>Meet Phil</div>
        <h1 id="meet-phil-title" className={s.h1}>
          Phil works inside your workspace. Ask him what you would ask a colleague.
        </h1>
        <p className={page.lede}>
          He reads your grants, donors, programs and finances, answers with sources, and drafts the
          next step. Nothing is sent or changed until you say yes.
        </p>

        <div className={page.stack}>
          <div className={page.caps} id="meet-phil-area-label">
            Pick an area
          </div>
          <div
            role="tablist"
            aria-labelledby="meet-phil-area-label"
            className={page.row}
            onKeyDown={onTabKey}
          >
            {PHIL_AREAS.map((a) => {
              const on = a.id === state.area;
              return (
                <button
                  key={a.id}
                  id={tabId(a.id)}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-controls={QUESTIONS_ID}
                  tabIndex={on ? 0 : -1}
                  className={on ? `${s.tab} ${s.tabOn}` : s.tab}
                  onClick={() => pickArea(a.id)}
                >
                  <span className={page.dot} style={{ background: a.accent }} aria-hidden="true" />
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          id={QUESTIONS_ID}
          role="tabpanel"
          aria-labelledby={tabId(state.area)}
          className={page.stack}
        >
          <div className={page.caps}>Then ask</div>
          {area.qs.map((x, i) => {
            const on = i === state.q;
            return (
              <button
                key={x.q}
                type="button"
                aria-pressed={on}
                className={on ? `${s.question} ${page.pickOn} ${s.questionOn}` : s.question}
                onClick={() => pickQuestion(i)}
              >
                <span>{x.q}</span>
                <ArrowIcon />
              </button>
            );
          })}
        </div>

        <div className={`${page.caption} ${s.note}`}>
          Illustrative workspace. Names and figures are examples.
        </div>
      </div>

      <PhilChatPanel area={area} run={state} onApprove={approve} onEdit={edit} />
    </section>
  );
};

export default MeetPhilHero;
