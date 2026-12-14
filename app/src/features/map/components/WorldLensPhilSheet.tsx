import { Minus, X } from 'lucide-react';
import { useState } from 'react';
import { isVoiceDictationEnabled, useVoiceDictation, VoiceMicButton } from '@features/voice';
import { useEscapeToClose, useOverlayStack } from '@/components/ui/modal/useModalContract';
import type { WorldLensAskState } from '../hooks/useWorldLensAsk';
import type { AskResponder } from '../utils/worldLensAsk';
import { getDiscoveryCategoryTag } from '../utils/categoryTag';
import styles from './worldLensPhilSheet.module.css';

/**
 * Phil's answer to a World Lens question, bottom right as the approved mockup
 * draws it: the question as a bubble, a serif headline, one paragraph, the
 * responders with Give, "How I got this" as the verbs' receipt lines, the
 * gaps, follow-up chips, and a mic with an "Ask about this place" input.
 * Minimized, it is the Phil capsule. Every line comes from a verb result.
 */
type Props = {
  state: WorldLensAskState;
  onAsk: (question: string) => void;
  onDismiss: () => void;
  onToggleMinimized: () => void;
  onSelectResponder: (id: string) => void;
};

function ResponderRow({ r, onSelect }: { r: AskResponder; onSelect: (id: string) => void }) {
  return (
    <li className={styles.row}>
      <span className={styles.tag} aria-hidden="true">
        {getDiscoveryCategoryTag(r.category)}
      </span>
      <button type="button" className={styles.rowMain} onClick={() => onSelect(r.id)}>
        <span className={styles.rowName}>{r.name}</span>
        <span className={styles.rowMeta}>
          {r.place ? `${r.place} · ` : ''}
          <span className={styles.basis}>
            {r.basis === 'declared' ? 'Declared this area' : 'Located here'}
          </span>
        </span>
      </button>
      <button type="button" className={styles.give} onClick={() => onSelect(r.id)}>
        Give
      </button>
    </li>
  );
}

export function WorldLensPhilSheet({
  state,
  onAsk,
  onDismiss,
  onToggleMinimized,
  onSelectResponder,
}: Props) {
  const [draft, setDraft] = useState('');
  const dictation = useVoiceDictation((text) => {
    const next = draft ? `${draft} ${text}`.trim() : text;
    setDraft('');
    onAsk(next);
  });
  // Not a modal: the map stays live behind it and there is no scrim. It still
  // joins the overlay stack so Escape puts it away (to the capsule) in order.
  const open = state.status !== 'idle' && !state.minimized;
  const overlayId = useOverlayStack(open, 1);
  useEscapeToClose(open, overlayId, onToggleMinimized, open);
  if (state.status === 'idle') return null;
  const place = state.answer?.placeNames[0];
  if (state.minimized) {
    return (
      <button
        type="button"
        className={`${styles.capsule} discoveryGlassPanel discoveryGlassPill`}
        onClick={onToggleMinimized}
      >
        <span className={styles.capsuleName}>Phil</span>
        <span className={styles.capsuleHint}>
          {place ? `Ask about ${place}` : 'Open the answer'}
        </span>
      </button>
    );
  }
  const submit = () => {
    const q = draft.trim();
    if (!q) return;
    setDraft('');
    onAsk(q);
  };
  const a = state.answer;
  return (
    <section
      className={`${styles.sheet} discoveryGlassPanel`}
      aria-label="Phil's answer about this place"
    >
      <header className={styles.head}>
        <span className={styles.name}>Phil</span>
        <span className={styles.status}>
          {state.status === 'loading'
            ? 'Reading the World Lens'
            : a?.camera
              ? 'Moved the map'
              : state.status === 'error'
                ? 'Could not answer'
                : ''}
        </span>
        <button
          type="button"
          className={styles.iconButton}
          onClick={onToggleMinimized}
          aria-label="Minimize"
        >
          <Minus size={12} aria-hidden="true" />
        </button>
        <button type="button" className={styles.iconButton} onClick={onDismiss} aria-label="Close">
          <X size={12} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.body}>
        <p className={styles.bubble}>{state.question}</p>
        {state.status === 'loading' ? (
          <div className={styles.skeleton} role="status" aria-label="Reading the World Lens">
            <span />
            <span />
            <span />
          </div>
        ) : null}
        {state.status === 'error' ? (
          <p className={styles.error} role="alert">
            {state.error}{' '}
            <button type="button" className={styles.link} onClick={() => onAsk(state.question)}>
              Try again
            </button>
          </p>
        ) : null}
        {a ? (
          <>
            <h2 className={styles.headline}>{a.headline}</h2>
            <p className={styles.text}>{a.body}</p>
            {a.responders.length > 0 ? (
              <ul className={styles.list}>
                {a.responders.map((r) => (
                  <ResponderRow key={r.id} r={r} onSelect={onSelectResponder} />
                ))}
                {a.moreCount > 0 ? (
                  <li className={styles.more}>
                    {a.moreCount} more on Mind Light in {a.placeNames.join(', ')}
                  </li>
                ) : null}
              </ul>
            ) : null}
            <div className={styles.receipts}>
              <p className={styles.eyebrow}>How I got this</p>
              {a.receipts.map((line) => (
                <p key={line} className={styles.receipt}>
                  {line}
                </p>
              ))}
              {a.gaps.map((line) => (
                <p key={line} className={`${styles.receipt} ${styles.gap}`}>
                  {line}
                </p>
              ))}
            </div>
            <div className={styles.chips}>
              {a.followUps.map((q) => (
                <button key={q} type="button" className={styles.chip} onClick={() => onAsk(q)}>
                  {q}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>
      <form
        className={styles.foot}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {isVoiceDictationEnabled() && dictation.speechSupported ? (
          <VoiceMicButton
            isListening={dictation.isListening}
            onClick={dictation.toggleListening}
            size={34}
            label="Talk to Phil"
          />
        ) : null}
        <input
          type="text"
          className={styles.input}
          value={draft}
          placeholder={place ? `Ask about ${place}` : 'Ask about this place'}
          aria-label="Ask Phil"
          onChange={(e) => setDraft(e.target.value)}
        />
      </form>
    </section>
  );
}
