import { useState } from 'react';

import { PhilLine, SectionHead } from '../shared/ProductPageFrame';
import { useTypewriter } from '../lib/useTypewriter';
import p from '../shared/productPage.module.css';
import { DRAFT_QUESTION, DRAFT_SOURCES, DRAFT_TEXT } from './grantsData';
import s from './grantsDetails.module.css';

const STAGES = ['Requirements', 'Eligibility', 'Questions', 'Draft', 'Review and Approval'];

/** Section 4: an answer typed from the org's own records, with each citation
 * lighting the source it came from. */
const DraftWithSources = () => {
  const { typed, done, replay } = useTypewriter(DRAFT_TEXT);
  const [lit, setLit] = useState<number | null>(null);

  return (
    <section
      className={`${p.section} ${p.sectionRule} ${s.interactivePreview}`}
      id="draft"
      aria-labelledby="grants-draft"
    >
      <SectionHead
        id="grants-draft"
        eyebrow="Draft from your own records"
        title="Proposals written from your real filings, with citations attached."
        aside={
          <p className={p.aside}>
            Illustrative draft with example sources. Select or focus a citation to highlight its
            source.
          </p>
        }
      />
      <div className={s.draftGrid}>
        <div className={p.panel}>
          <div className={p.tabs} aria-label="Example application stages">
            {STAGES.map((st) => (
              <span key={st} className={st === 'Questions' ? `${p.tab} ${p.tabOn}` : p.tab}>
                {st}
              </span>
            ))}
          </div>
          <div className={p.caps}>Question 4 of 12</div>
          <p className={s.question}>{DRAFT_QUESTION}</p>
          <div className={s.draft} aria-live="polite" aria-busy={!done}>
            {typed}
            {!done && <span className={s.caret} aria-hidden="true" />}
          </div>
          <div className={p.row}>
            {DRAFT_SOURCES.map((src) => (
              <button
                key={src.id}
                type="button"
                className={p.chip}
                aria-controls={`draft-source-${src.id}`}
                aria-pressed={lit === src.id}
                onClick={() => setLit(src.id)}
                onMouseEnter={() => setLit(src.id)}
                onMouseLeave={() => setLit(null)}
                onFocus={() => setLit(src.id)}
                onBlur={() => setLit(null)}
              >
                {src.label}
              </button>
            ))}
            <button
              type="button"
              className={p.ghost}
              style={{ marginLeft: 'auto' }}
              onClick={replay}
            >
              Write it again
            </button>
          </div>
          <PhilLine>
            Example draft only. No application is saved or submitted from this preview.
          </PhilLine>
        </div>
        <div className={p.stack}>
          <div className={p.caps}>Sources in this answer</div>
          {DRAFT_SOURCES.map((src) => (
            <div
              key={src.id}
              className={lit === src.id ? `${s.source} ${s.sourceLit}` : s.source}
              id={`draft-source-${src.id}`}
              data-testid={`source-${src.id}`}
            >
              <div className={s.sourceTitle}>{src.title}</div>
              <div className={p.caption}>{src.meta}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default DraftWithSources;
