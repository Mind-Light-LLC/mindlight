import { useState } from 'react';

import { PhilLine, WorkspaceTitle } from '../shared/ProductPageFrame';
import p from '../shared/productPage.module.css';
import {
  GRANT_CARDS,
  GRANT_FILTERS,
  TRAIL_STEPS,
  matchesFilter,
  type GrantCard,
  type GrantFilter,
  type GrantStatus,
} from './grantsData';
import s from './grants.module.css';

const BADGE: Record<GrantStatus, string> = {
  Researching: s.badgeNeutral,
  Drafting: s.badgeAccent,
  'In review': s.badgeInfo,
  Submitted: s.badgeInfo,
  Awarded: s.badgeGood,
  Declined: s.badgeNeutral,
};
const DUE: Record<GrantCard['dueTone'], string> = {
  soon: s.dueSoon,
  later: s.dueLater,
  closed: s.dueClosed,
};

const Card = ({ card }: { card: GrantCard }) => {
  const pct = Math.round((100 * card.answered) / card.questions);
  return (
    <article className={`${p.card} ${p.rise} ${s.grantCard}`} aria-label={card.title}>
      <div className={s.cardTop}>
        <h3 className={s.cardTitle}>{card.title}</h3>
        <span className={`${p.badge} ${BADGE[card.status]}`}>{card.status}</span>
      </div>
      <div className={s.cardMeta}>
        <span>{card.funder}</span>
        <span>{card.amount} requested</span>
        <span className={DUE[card.dueTone]}>{card.due}</span>
      </div>
      <div className={s.progressRow}>
        <div className={s.progress} aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
        <span className={s.progressLabel}>
          {card.answered} of {card.questions} answered ({pct}%)
        </span>
      </div>
      <div className={s.cardFoot}>
        <ol className={s.trail} aria-label="Trail">
          {TRAIL_STEPS.map((step, i) => {
            const state = i < card.trailDone ? s.dotDone : i === card.trailDone ? s.dotNow : '';
            return (
              <li key={step} className={`${s.dot} ${state}`} title={step}>
                <span className={s.srOnly}>{step}</span>
              </li>
            );
          })}
        </ol>
        <span className={p.accentBtn} title="Example next step">
          {card.next}
        </span>
      </div>
    </article>
  );
};

/** The hero replica: the Grants workspace with its Timeline board, filterable. */
const GrantsBoard = () => {
  const [filter, setFilter] = useState<GrantFilter>('All');
  const cards = GRANT_CARDS.filter((c) => matchesFilter(c, filter));

  return (
    <div className={p.panel} aria-label="Grants workspace, illustrative">
      <WorkspaceTitle
        name="Grants"
        subtitle="Every grant you're working, from first read to hearing back."
      />
      <div className={p.tabs} aria-label="Example workspace sections">
        <span className={`${p.tab} ${p.tabOn}`}>Timeline</span>
        <span className={p.tab}>Answer Library</span>
      </div>
      <div className={p.row} role="group" aria-label="Filter the board">
        {GRANT_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            className={filter === f ? `${p.pill} ${p.pillOn}` : p.pill}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <div className={s.boardBar}>
        <span className={p.caption}>
          {cards.length} {cards.length === 1 ? 'grant' : 'grants'} on the board
        </span>
        <span className={`${p.pill} ${p.pillOn}`}>By grant</span>
      </div>
      <div className={s.cards}>
        {cards.map((card) => (
          <Card key={card.id} card={card} />
        ))}
        {cards.length === 0 && <p className={s.empty}>Nothing in this stage yet.</p>}
      </div>
      <PhilLine>
        This is an example grant board. Filter by stage to explore it; no grant records are changed.
      </PhilLine>
    </div>
  );
};

export default GrantsBoard;
