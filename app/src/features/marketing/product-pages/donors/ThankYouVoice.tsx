import { useState } from 'react';

import { PhilLine, SectionHead } from '../shared/ProductPageFrame';
import { CheckIcon } from '../shared/icons';
import { useTypewriter } from '../lib/useTypewriter';
import p from '../shared/productPage.module.css';
import { PAST_LETTERS, THANK_YOU_NOTE } from './donorsData';
import s from './donorsVoice.module.css';

/** Section 3: a thank-you note typed in the org's own voice, approved on a card. */
const ThankYouVoice = () => {
  const { typed, done, replay } = useTypewriter(THANK_YOU_NOTE, 2);
  const [approved, setApproved] = useState(false);
  const status = approved ? 'Example approved' : done ? 'Needs your yes' : 'Writing';

  return (
    <section className={`${p.section} ${p.sectionRule}`} id="voice" aria-labelledby="donors-voice">
      <SectionHead
        id="donors-voice"
        eyebrow="Thank-you notes in your own voice"
        title="Thank every donor in your own voice, not a template."
        aside={
          <p className={p.aside}>
            Phil writes from the letters you have already sent. The draft waits on a card; nothing
            goes out until you say yes.
          </p>
        }
      />
      <div className={s.voiceGrid}>
        <div className={p.stack}>
          <div className={p.caps}>Your past letters, the voice he learned from</div>
          {PAST_LETTERS.map((l) => (
            <blockquote key={l.to} className={s.letter}>
              <b>{l.to}</b>
              {l.body}
            </blockquote>
          ))}
          <PhilLine>Phil reads only the letters in this workspace.</PhilLine>
        </div>
        <div className={p.panel}>
          <div className={s.noteHead}>
            <span className={s.noteCaps}>Say thank you · Maria Chen</span>
            <span className={`${p.badge} ${s.badgeAmber}`}>{status}</span>
          </div>
          <p className={p.caption}>
            Maria doubled her gift on Sep 20: $500, up from $250 last year.
          </p>
          <div className={s.note} aria-live="polite" aria-busy={!done}>
            {typed}
            {!done && <span className={s.caret} aria-hidden="true" />}
          </div>
          {approved ? (
            <div className={s.toast} role="status">
              <CheckIcon size={16} width={2.5} />
              Example approved. No email was sent and no donor record was changed.
              <button
                type="button"
                className={s.toastBtn}
                onClick={() => {
                  setApproved(false);
                  replay();
                }}
              >
                Try another
              </button>
            </div>
          ) : (
            <div className={p.row}>
              <button
                type="button"
                className={p.gold}
                disabled={!done}
                onClick={() => setApproved(true)}
              >
                Preview approval
              </button>
              <button type="button" className={p.ghost} onClick={replay}>
                Write it again
              </button>
              <span className={p.caption} style={{ marginLeft: 'auto' }}>
                Example only. Nothing is sent.
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default ThankYouVoice;
