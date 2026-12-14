import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Check, ChevronLeft, ChevronRight, Lock, Pencil, X } from 'lucide-react';
import { GlassButton } from '@components/ui/glass';
import { domainAccentStyleVars, resolveBlockDomainAccent } from './philBlockAccent';
import styles from './philActionCard.module.css';

/**
 * Phil's one action card, slot 5 of the answer anatomy, drawn as the editable
 * draft card (Main artboard, beat 3, 2026-11-13): a gold eyebrow that names the
 * draft and where it stands, a lock line, a Fraunces title, one line of detail,
 * the draft's filled-in fields and message preview where it has them, then the
 * decision.
 *
 *  - `staged`: Approve (the one gold control), Edit and Reject. Nothing runs
 *    until a person clicks Approve, and the lock line says so. Reject writes
 *    nothing: it dismisses the card and says nothing changed, the same contract
 *    as PhilStagedCommitCard (UI-PHIL-03).
 *  - `approved`: "APPROVED" in the success hue, with the receipt line instead
 *    of controls.
 *  - `ready`: a draft or record Phil made that needs no approval to exist
 *    (a letter to open, a created program); the eyebrow names it and Edit or
 *    Open is the only control.
 *
 * A control whose handler is absent renders disabled, never hidden, so a host
 * that has not wired a decision shows an inert card instead of a missing one.
 * The card runs nothing itself: every control calls back to the host, which
 * routes money and outbound actions through the governed approval path.
 */
export type PhilActionCardState = 'staged' | 'approved' | 'ready';

/** One filled-in field of a draft (To, Sends, Signed), read out under its label. */
export interface PhilDraftField {
  label: string;
  value: string;
}

/** One recipient's copy of the message a draft sends. */
export interface PhilDraftMessage {
  /** Who this copy is for; null when every recipient gets the same text. */
  recipient: string | null;
  text: string;
}

/** The message a draft sends, previewed one recipient at a time. */
export interface PhilDraftPreview {
  /** Defaults to "Message". */
  label?: string;
  /** One copy per recipient, in send order; previous and next step through them. */
  messages: readonly PhilDraftMessage[];
}

export interface PhilActionCardProps {
  state: PhilActionCardState;
  /**
   * Not drawn: the draft card names itself in its eyebrow instead of an icon
   * tile. Optional so the hosts that still pass one compile unchanged.
   */
  icon?: LucideIcon;
  title: string;
  /** One line under the title. */
  detail?: React.ReactNode;
  /** Overrides the default eyebrow for the state (e.g. "Draft · Text message"). */
  eyebrow?: string;
  /**
   * The line beside the eyebrow. A staged card says "Nothing changes until you
   * approve"; a draft that sends passes "Nothing sends until you approve".
   * `null` hides it.
   */
  lockLine?: string | null;
  /** The draft's filled-in fields, read only; the draft changes through Edit. */
  fields?: readonly PhilDraftField[];
  preview?: PhilDraftPreview;
  approveLabel?: string;
  onApprove?: () => void;
  /** The host is running the approved action, so every control waits. */
  busy?: boolean;
  editLabel?: string;
  onEdit?: () => void;
  /** False where the action has no edit step (a Finances approval binds to a record revision). */
  editable?: boolean;
  rejectLabel?: string;
  /** Told when a person rejects; the card dismisses itself either way and writes nothing. */
  onReject?: () => void;
  /** A quiet note at the far end of the controls row ("Replies land in this thread"). */
  aside?: React.ReactNode;
  /** Shown instead of the controls when an approval did not go through. */
  outcome?: React.ReactNode;
  /** The approved state's receipt ("12 notes queued · every one still editable"). */
  receipt?: React.ReactNode;
  /** Extra body under the heading (a figure row, a quoted clause). */
  children?: React.ReactNode;
  /** Optional domain/workspace accent (e.g. grants, financials, donors, programs). */
  accent?: string | null;
  /** Optional room name used as fallback domain accent when `accent` is omitted. */
  room?: string | null;
  'data-testid'?: string;
}

const DEFAULT_EYEBROW: Record<PhilActionCardState, string> = {
  staged: 'Staged · needs your yes',
  approved: 'Approved',
  ready: 'Ready',
};

/** What a staged card promises when its host names nothing more specific. */
const STAGED_LOCK_LINE = 'Nothing changes until you approve';

export function PhilActionCard({
  state,
  title,
  detail,
  eyebrow,
  lockLine,
  fields,
  preview,
  approveLabel = 'Approve',
  onApprove,
  busy = false,
  editLabel = 'Edit',
  onEdit,
  editable = true,
  rejectLabel = 'Reject',
  onReject,
  aside,
  outcome,
  receipt,
  children,
  accent,
  room,
  'data-testid': testId = 'phil-action-card',
}: PhilActionCardProps): React.ReactElement {
  const showApprove = state === 'staged';
  const [rejected, setRejected] = useState(false);
  if (showApprove && rejected) {
    return (
      <p className={styles.rejected} data-testid={`${testId}-rejected`}>
        Declined. Nothing changed.
      </p>
    );
  }
  const lock = lockLine === undefined ? (showApprove ? STAGED_LOCK_LINE : null) : lockLine;
  const resolvedAccent = resolveBlockDomainAccent({ accent, room });
  const accentStyle = resolvedAccent ? domainAccentStyleVars(resolvedAccent) : undefined;
  return (
    <section
      className={styles.card}
      data-state={state}
      data-accent={resolvedAccent?.domain}
      style={accentStyle}
      aria-label={title}
      data-testid={testId}
    >
      <div className={styles.top}>
        <p className={styles.eyebrow} data-testid={`${testId}-eyebrow`}>
          {eyebrow ?? DEFAULT_EYEBROW[state]}
        </p>
        {lock ? (
          <p className={styles.lock} data-testid={`${testId}-lock`}>
            <Lock size={13} strokeWidth={2.2} aria-hidden />
            {lock}
          </p>
        ) : null}
      </div>
      <h3 className={styles.title}>{title}</h3>
      {detail ? <p className={styles.detail}>{detail}</p> : null}
      {fields && fields.length > 0 ? (
        <dl className={styles.fields} data-testid={`${testId}-fields`}>
          {fields.map((field) => (
            <div key={field.label} className={styles.field}>
              <dt className={styles.label}>{field.label}</dt>
              <dd className={styles.pill}>{field.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {preview && preview.messages.length > 0 ? (
        <DraftPreview preview={preview} testId={testId} />
      ) : null}
      {children ? <div className={styles.body}>{children}</div> : null}
      {state === 'approved' ? (
        receipt ? (
          <p className={styles.receipt} data-testid={`${testId}-receipt`}>
            <Check size={14} strokeWidth={2.6} aria-hidden />
            {receipt}
          </p>
        ) : null
      ) : outcome ? (
        <p className={styles.outcome} role="status" data-testid={`${testId}-receipt`}>
          {outcome}
        </p>
      ) : (
        <div className={styles.controls}>
          {showApprove ? (
            <GlassButton
              type="button"
              size="md"
              tone="gold"
              disabled={busy || !onApprove}
              onClick={onApprove}
              data-approval="required"
              data-testid={`${testId}-approve`}
            >
              {approveLabel}
            </GlassButton>
          ) : null}
          {editable ? (
            <GlassButton
              type="button"
              size="md"
              tone="clear"
              disabled={busy || !onEdit}
              onClick={onEdit}
              data-testid={`${testId}-edit`}
            >
              <Pencil size={14} strokeWidth={2.2} aria-hidden />
              {editLabel}
            </GlassButton>
          ) : null}
          {aside || showApprove ? (
            <div className={styles.end}>
              {aside ? <p className={styles.aside}>{aside}</p> : null}
              {showApprove ? (
                <GlassButton
                  type="button"
                  size="md"
                  tone="clear"
                  disabled={busy}
                  onClick={() => {
                    setRejected(true);
                    onReject?.();
                  }}
                  data-testid={`${testId}-reject`}
                >
                  <X size={14} strokeWidth={2.4} aria-hidden />
                  {rejectLabel}
                </GlassButton>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

/** The message preview, stepping through recipients with previous and next. */
function DraftPreview({ preview, testId }: { preview: PhilDraftPreview; testId: string }) {
  const [index, setIndex] = useState(0);
  const total = preview.messages.length;
  const at = Math.min(index, total - 1);
  const message = preview.messages[at];
  const position = total > 1 ? `${at + 1} of ${total}` : null;
  const caption = message.recipient
    ? `Preview for ${message.recipient}${position ? `, ${position}` : ''}`
    : position;
  return (
    <div className={styles.preview} data-testid={`${testId}-preview`}>
      <div className={styles.previewHead}>
        <span className={styles.label}>{preview.label ?? 'Message'}</span>
        {caption ? (
          <span className={styles.pager}>
            <span aria-live="polite">{caption}</span>
            {total > 1 ? (
              <>
                <button
                  type="button"
                  className={styles.pageButton}
                  aria-label="Previous recipient"
                  disabled={at === 0}
                  onClick={() => setIndex(at - 1)}
                >
                  <ChevronLeft size={12} strokeWidth={2.4} aria-hidden />
                </button>
                <button
                  type="button"
                  className={styles.pageButton}
                  aria-label="Next recipient"
                  disabled={at === total - 1}
                  onClick={() => setIndex(at + 1)}
                >
                  <ChevronRight size={12} strokeWidth={2.4} aria-hidden />
                </button>
              </>
            ) : null}
          </span>
        ) : null}
      </div>
      <p className={styles.message}>{message.text}</p>
    </div>
  );
}
