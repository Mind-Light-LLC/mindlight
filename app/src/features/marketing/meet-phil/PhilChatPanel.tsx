import type { PhilArea } from './playgroundData';
import type { PhilRunState } from './usePhilRun';
import { CheckIcon, SparkIcon, SpinIcon } from './icons';
import page from './meetPhil.module.css';
import s from './playground.module.css';

interface PhilChatPanelProps {
  area: PhilArea;
  run: PhilRunState;
  onApprove: () => void;
  onEdit: () => void;
}

const GREEN = 'var(--mp-green)';
const GOLD = 'var(--mp-gold)';

/** The right half of the hero: Phil's panel replaying one run of the playground. */
const PhilChatPanel = ({ area, run, onApprove, onEdit }: PhilChatPanelProps) => {
  const question = area.qs[run.q] ?? area.qs[0];
  const { staged } = question;
  const n = question.tools.length;
  const { step, approved } = run;
  const working = step <= n;
  const status = working ? 'Working on it' : approved ? 'Done' : 'Waiting for your yes';
  const statusColor = working ? undefined : approved ? GREEN : GOLD;

  return (
    <div className={s.panel} role="region" aria-label="Phil, example conversation">
      <div className={s.head}>
        <SparkIcon size={15} />
        <span>Phil</span>
        <span className={page.pill}>{area.label} workspace</span>
        <span className={s.status} style={{ color: statusColor }} aria-live="polite">
          {status}
        </span>
      </div>

      <div className={s.ask}>{question.q}</div>

      {step > 0 && (
        <ul className={s.list}>
          {question.tools.slice(0, Math.min(step, n)).map((label, i) => (
            <li key={label} className={`${s.tool} ${s.rise}`}>
              {step > i + 1 ? (
                <CheckIcon size={14} stroke={GREEN} width={2.6} />
              ) : (
                <SpinIcon className={s.spin} />
              )}
              {label}
            </li>
          ))}
        </ul>
      )}

      {step >= n + 1 && (
        <div className={`${page.stack} ${s.rise}`}>
          <p className={s.answerText}>
            {question.segs.map(([text, cite]) => (
              <span key={text}>
                {text}
                {cite > 0 && (
                  <span className={s.cite} title={`Source ${cite}`}>
                    {cite}
                  </span>
                )}
              </span>
            ))}
          </p>
          <ol className={s.sources} aria-label="Sources">
            {question.sources.map((text, i) => (
              <li key={text} className={s.source}>
                <b>{i + 1}</b>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {step >= n + 2 && (
        <div className={`${s.staged} ${s.rise}`}>
          <div className={s.stagedHead}>
            <span className={s.stagedEyebrow}>
              {approved ? 'Approved by you' : 'Waiting for your yes'}
            </span>
            <span>{staged.kind}</span>
          </div>
          <strong>{staged.title}</strong>
          <div className={s.list}>
            {staged.lines.map((line) => (
              <div key={line} className={s.stagedLine}>
                <CheckIcon size={13} stroke={GOLD} width={2.4} />
                <span>{line}</span>
              </div>
            ))}
          </div>
          {approved ? (
            <div className={`${s.done} ${s.rise}`}>
              <CheckIcon size={16} stroke={GREEN} width={2.6} />
              {staged.done}
            </div>
          ) : (
            <div className={page.row}>
              <button type="button" className={s.approve} onClick={onApprove}>
                {staged.approve}
              </button>
              <button type="button" className={s.edit} onClick={onEdit}>
                Edit first
              </button>
            </div>
          )}
          {run.editing && !approved && (
            <div className={`${page.caption} ${s.rise}`}>
              Opens the draft beside the chat. Change anything, then approve.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PhilChatPanel;
