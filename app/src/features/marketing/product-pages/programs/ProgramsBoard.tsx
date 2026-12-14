import { useState } from 'react';

import { WorkspaceTitle } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import { PROGRAMS, PROGRAM_TABS, WORKSPACE_SECTIONS, type ProgramStatus } from './programsData';
import s from './programs.module.css';

const BADGE: Record<ProgramStatus, string> = { Active: s.badgeGood, Paused: s.badgeAmber };

/** The hero replica: the Programs workspace with its cards; pick one to see
 * the sections of its workspace. */
const ProgramsBoard = () => {
  const [picked, setPicked] = useState(PROGRAMS[0].id);
  const program = PROGRAMS.find((x) => x.id === picked) ?? PROGRAMS[0];

  return (
    <div
      className={`${p.panel} ${s.interactivePreview}`}
      aria-label="Programs workspace, illustrative"
    >
      <WorkspaceTitle name="Programs" subtitle="The work you deliver, and its public profile." />
      <div className={p.tabs} aria-label="Example program areas">
        {PROGRAM_TABS.map((t) => (
          <span key={t} className={t === 'Programs' ? `${p.tab} ${p.tabOn}` : p.tab}>
            {t}
          </span>
        ))}
      </div>
      <div className={s.bar}>
        <span className={p.row}>
          <span className={`${p.pill} ${p.pillOn}`}>Workspaces</span>
          <span className={p.pill}>Templates</span>
        </span>
        <span className={p.caption}>Select a program to explore its example totals.</span>
      </div>
      <div className={s.cards} role="group" aria-label="Programs">
        {PROGRAMS.map((x, i) => {
          const on = x.id === picked;
          return (
            <button
              key={x.id}
              type="button"
              aria-pressed={on}
              className={
                on
                  ? `${p.card} ${p.rise} ${s.pcard} ${s.pcardOn}`
                  : `${p.card} ${p.rise} ${s.pcard}`
              }
              style={{ animationDelay: `${i * 60}ms` }}
              onClick={() => setPicked(x.id)}
            >
              <span className={s.cardTop}>
                <span className={s.cardName}>{x.name}</span>
                <span className={s.cardTags}>
                  <span className={s.onMap}>On the map</span>
                  <span className={`${p.badge} ${BADGE[x.status]}`}>{x.status}</span>
                </span>
              </span>
              <span className={s.desc}>{x.description}</span>
              <span className={s.meta}>
                <span>{x.staffing}</span>
                <span>{x.frequency}</span>
                <span className={s.served}>{x.served} beneficiaries served</span>
              </span>
              <span className={s.money}>
                <span>
                  <span className={s.moneyLabel}>Money in</span>
                  <span className={s.moneyValue}>{x.moneyIn}</span>
                </span>
                <span>
                  <span className={s.moneyLabel}>Spend</span>
                  <span className={s.moneyValue}>{x.spend}</span>
                </span>
                <span>
                  <span className={s.moneyLabel}>Net</span>
                  <span className={s.moneyValue}>{x.net}</span>
                </span>
                <span>
                  <span className={s.moneyLabel}>Grant coverage</span>
                  <span className={s.moneyValue}>{x.coverage}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className={s.sections}>
        <span className={p.caption}>{program.name}:</span>
        {WORKSPACE_SECTIONS.map((sec, i) => (
          <span key={sec} className={i === 0 ? `${p.pill} ${p.pillOn}` : p.pill}>
            {sec}
          </span>
        ))}
        <span className={p.caption}>Illustrative workspace sections</span>
      </div>
    </div>
  );
};

export default ProgramsBoard;
