import { useState } from 'react';

import { APPROVAL_COLS, type ApprovalColumnId } from './sectionData';
import { ChevronIcon, ShieldIcon } from './icons';
import s from './meetPhil.module.css';

const DETAIL_ID = 'meet-phil-approval-detail';

/** Section 2: what Phil does alone, what waits for a yes, and what is never his. */
const ApprovalLine = () => {
  const [sel, setSel] = useState<{ col: ApprovalColumnId; idx: number }>({ col: 'yes', idx: 0 });
  const column = APPROVAL_COLS.find((c) => c.id === sel.col) ?? APPROVAL_COLS[1];
  const item = column.items[sel.idx] ?? column.items[0];

  return (
    <section className={s.section} aria-labelledby="meet-phil-approval">
      <div className={s.stack} style={{ maxWidth: 820 }}>
        <div className={s.eyebrow}>How Phil works</div>
        <h2 id="meet-phil-approval" className={s.h2}>
          Phil does the reading and the drafting. You make the calls.
        </h2>
        <p className={s.lede}>Click any action to see an example.</p>
      </div>

      <div className={s.cols}>
        {APPROVAL_COLS.map((c) => {
          const active = c.id === sel.col;
          return (
            <div key={c.id} className={active ? `${s.col} ${s.colActive}` : s.col}>
              <span className={s.badge} style={{ color: c.tone }}>
                {c.tag}
              </span>
              <h3 className={s.colTitle}>{c.title}</h3>
              <p className={s.colSub}>{c.sub}</p>
              <div className={s.stack} style={{ gap: 8 }}>
                {c.items.map((it, i) => {
                  const on = active && i === sel.idx;
                  return (
                    <button
                      key={it.label}
                      type="button"
                      aria-pressed={on}
                      aria-controls={DETAIL_ID}
                      className={on ? `${s.item} ${s.pickOn} ${s.itemOn}` : s.item}
                      onClick={() => setSel({ col: c.id, idx: i })}
                    >
                      <span>{it.label}</span>
                      <ChevronIcon />
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div id={DETAIL_ID} className={s.detail} aria-live="polite">
        <div className={s.stack} style={{ gap: 8 }}>
          <div className={s.caps}>
            {column.tag}: {item.label}
          </div>
          <p className={s.detailEx}>{item.ex}</p>
        </div>
        <div className={s.guard}>
          <ShieldIcon />
          <div>{item.guard}</div>
        </div>
      </div>
    </section>
  );
};

export default ApprovalLine;
