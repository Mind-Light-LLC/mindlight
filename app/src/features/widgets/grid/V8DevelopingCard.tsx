import { AlertCircle, Check, RotateCcw, Sparkles } from 'lucide-react';
import styles from './v8ViewCard.module.css';

export type DevelopingStage = 'developing' | 'compiling' | 'verifying' | 'error';

export interface V8DevelopingCardProps {
  promptPreview: string;
  stage?: DevelopingStage;
  explanation?: string | null;
  verificationDetail?: string | null;
  errorMessage?: string | null;
  onRetry?: () => void;
  onCancel?: () => void;
}

const STAGES: readonly [Exclude<DevelopingStage, 'error'>, string, string][] = [
  ['developing', 'Developing card', 'Composing card structure with Phil'],
  ['compiling', 'Compiling data', 'Checking workspace records'],
  ['verifying', 'Ensuring output works', 'Verifying output preview'],
];

export function V8DevelopingCard(props: V8DevelopingCardProps) {
  const {
    promptPreview,
    stage = 'developing',
    explanation,
    verificationDetail,
    errorMessage,
    onRetry,
    onCancel,
  } = props;
  const s = styles,
    isError = stage === 'error',
    exp = explanation?.trim() || '';
  const active = stage === 'verifying' ? 2 : stage === 'compiling' || (isError && exp) ? 1 : 0;

  return (
    <section
      className={s.developingCard}
      aria-live="polite"
      aria-busy={!isError}
      data-stage={stage}
      data-testid="v8-developing-card"
    >
      <header className={s.developingHead}>
        <span
          className={isError ? `${s.developingBadge} ${s.developingBadgeError}` : s.developingBadge}
        >
          {isError ? (
            <AlertCircle size={14} aria-hidden="true" />
          ) : (
            <Sparkles size={14} aria-hidden="true" />
          )}
          <span>{isError ? 'Could not build card' : 'Phil is drafting your card'}</span>
        </span>
        {!isError && onCancel && (
          <button type="button" className={s.ghostBtn} onClick={onCancel}>
            Cancel
          </button>
        )}
      </header>
      <p className={s.developingPrompt}>{promptPreview}</p>
      <ol className={`${s.stageText} ${s.plainList}`} aria-label="Card build progress">
        {STAGES.map(([key, label, def], i) => {
          const st =
            i < active ? 'done' : i === active ? (isError ? 'failed' : 'active') : 'pending';
          const detail =
            key === 'verifying' && verificationDetail?.trim() ? verificationDetail.trim() : def;
          return (
            <li
              key={key}
              className={s.stageItem}
              data-stage-status={st}
              aria-current={st === 'active' ? 'step' : undefined}
            >
              <span className={s.stageDot} aria-hidden="true">
                {st === 'done' ? <Check size={11} /> : st === 'failed' ? '!' : i + 1}
              </span>
              <div className={s.stageText}>
                <span className={s.reviewCopy}>{label}</span>
                <span>{detail}</span>
              </div>
            </li>
          );
        })}
      </ol>
      {exp && stage !== 'developing' && (
        <p className={s.inlineBox} data-testid="v8-developing-explanation">
          {exp}
        </p>
      )}
      {isError && (
        <div
          role="alert"
          className={`${s.inlineBox} ${s.inlineAlert}`}
          data-testid="v8-developing-error"
        >
          <span>{errorMessage?.trim() || 'Phil could not draft that card right now.'}</span>
          <div className={s.pillGroup}>
            {onRetry && (
              <button type="button" className={s.primaryBtn} onClick={onRetry}>
                <RotateCcw size={12} aria-hidden="true" /> Retry
              </button>
            )}
            {onCancel && (
              <button type="button" className={s.ghostBtn} onClick={onCancel}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
