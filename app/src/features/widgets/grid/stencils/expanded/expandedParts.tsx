/**
 * Shared pieces of the expanded surface: budget-clamped text, chip rows and the action
 * button. An action with `confirm` asks inline before it calls `onAction`, and shows that
 * it is working while the callback's promise is pending, so a governed write always has a
 * human's explicit yes and never fires twice.
 */
import { createContext, useContext, useState } from 'react';
import { Check } from 'lucide-react';
import { clampStencilText, type StencilTextSlot } from '../stencilLayout';
import type {
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedChipGroup,
} from './expandedTypes';
import styles from './expandedSurface.module.css';

/** Text cut to its slot's budget, with the full text in `title` when it was cut. */
export function ClampText({
  text,
  slot,
  className,
}: {
  text: string;
  slot: StencilTextSlot;
  className?: string;
}) {
  const shown = clampStencilText(text, slot);
  return (
    <span className={className} title={shown === text ? undefined : text}>
      {shown}
    </span>
  );
}

/** True inside a surface whose viewer can only look: action buttons are not drawn. */
export const ExpandedReadOnlyContext = createContext(false);

export type ExpandedAct = (event: ExpandedActionEvent) => void | Promise<void>;

const TONE_CLASS: Record<ExpandedAction['tone'], string | undefined> = {
  primary: styles.btnPrimary,
  outline: styles.btnOutline,
  quiet: styles.btnQuiet,
  done: styles.donePill,
};

type Phase = 'idle' | 'confirming' | 'busy' | 'failed';

/** One action. Never writes by itself: it calls `onAction` with its id and item. */
export function ExpandedActionButton({
  action,
  itemId,
  onAction,
}: {
  action: ExpandedAction;
  itemId?: string;
  onAction?: ExpandedAct;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const readOnly = useContext(ExpandedReadOnlyContext);
  if (action.tone === 'done') {
    return (
      <span className={styles.donePill} data-stencil-bubble="">
        <Check size={12} aria-hidden="true" />
        <ClampText text={action.label} slot="cta" />
      </span>
    );
  }
  if (readOnly) return null;
  const run = async () => {
    if (!onAction) return;
    setPhase('busy');
    try {
      await onAction({ actionId: action.id, itemId });
      setPhase('idle');
    } catch {
      setPhase('failed');
    }
  };
  if (phase === 'confirming' && action.confirm) {
    return (
      <span className={styles.confirmRow} role="group" aria-label={action.confirm.prompt}>
        <span className={styles.confirmPrompt} data-stencil-bubble="">
          {clampStencilText(action.confirm.prompt, 'calloutNote')}
        </span>
        <button type="button" className={styles.btnQuiet} onClick={() => setPhase('idle')}>
          Cancel
        </button>
        <button type="button" className={styles.btnPrimary} onClick={() => void run()}>
          <ClampText text={action.confirm.confirmLabel} slot="cta" />
        </button>
      </span>
    );
  }
  const busy = phase === 'busy';
  return (
    <span className={styles.actionWrap}>
      <button
        type="button"
        className={TONE_CLASS[action.tone]}
        disabled={action.disabled || busy || !onAction}
        aria-busy={busy || undefined}
        data-stencil-bubble=""
        data-action-id={action.id}
        onClick={() => (action.confirm ? setPhase('confirming') : void run())}
      >
        <ClampText text={action.label} slot="cta" />
      </button>
      {phase === 'failed' ? (
        <span className={styles.actionError} role="alert">
          Could not finish. Try again.
        </span>
      ) : null}
    </span>
  );
}

/** A row of chips, one active, each a button that reports its group and id. */
export function ExpandedChipRow({
  groupId,
  group,
  label,
  onSelect,
}: {
  groupId: string;
  group: ExpandedChipGroup;
  label: string;
  onSelect?: (event: ExpandedChipEvent) => void;
}) {
  return (
    <div className={styles.chipRow} role="group" aria-label={label}>
      {group.chips.map((chip) => {
        const active = chip.id === group.activeId;
        return (
          <button
            key={chip.id}
            type="button"
            className={active ? `${styles.chip} ${styles.chipActive}` : styles.chip}
            aria-pressed={active}
            data-stencil-bubble=""
            onClick={() => onSelect?.({ groupId, chipId: chip.id })}
          >
            <ClampText text={chip.label} slot="chip" />
          </button>
        );
      })}
    </div>
  );
}
