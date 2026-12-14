import React from 'react';
import { CheckCircle2, CircleHelp, Flag, UserRound } from 'lucide-react';
import type { PhilCard } from '@/types/philEnvelope';
import type { TaskActionV1 } from '../../lam';
import { PhilBlockCitations } from '../blocks/PhilBlockCitations';
import { renderInlineText } from '../phil-chat-messages/renderText';
import { splitCardActions } from '../philCardActions';
import {
  editedAtLabel,
  type ReviewCheckRow,
  type ReviewCheckStatus,
  type ReviewChecksView,
  type ReviewStagedFix,
} from './reviewChecksCardData';
import styles from './PhilReviewChecksCard.module.css';

/**
 * Review checks card (thread 6, "Check Maria's budget"): Phil checked a
 * teammate's work against a set of rules. The header names whose work it is and
 * against what; each check reads pass, flag or unknown with a one-line reason
 * that carries the numbers; a staged fix shows before and after; anything only a
 * person can do stays with a person.
 *
 * Governance: rendering executes nothing. The staged fix's Approve control hands
 * the card's `commits_on_approve` steps to `onApplyActions`, the host's governed
 * LAM runner, exactly like the generic card footer. Without that handler, or on a
 * read-only shared thread, the control renders disabled.
 *
 * Status is carried by an icon, a visible tally and an accessible label, never by
 * color alone. No `any`. No em dashes.
 */
export interface PhilReviewChecksCardProps {
  card: PhilCard;
  view: ReviewChecksView;
  onApplyActions?: (actions: TaskActionV1[], card: PhilCard) => void | Promise<void>;
  allowApply?: boolean;
  /** Clock for the "edited" stamp; injectable for tests. */
  now?: Date;
}

const STATUS_LABEL: Record<ReviewCheckStatus, string> = {
  pass: 'Pass',
  flag: 'Flagged',
  unknown: 'Not checked',
};

const STATUS_ICON_CLASS: Record<ReviewCheckStatus, string> = {
  pass: styles.iconPass,
  flag: styles.iconFlag,
  unknown: styles.iconUnknown,
};

function StatusIcon({ status }: { status: ReviewCheckStatus }) {
  const Icon = status === 'pass' ? CheckCircle2 : status === 'flag' ? Flag : CircleHelp;
  return (
    <span className={`${styles.icon} ${STATUS_ICON_CLASS[status]}`} aria-hidden="true">
      <Icon size={16} />
    </span>
  );
}

function CheckItem({ check }: { check: ReviewCheckRow }) {
  return (
    <li
      className={styles.check}
      data-testid="phil-review-check"
      data-check-id={check.id}
      data-status={check.status}
    >
      <StatusIcon status={check.status} />
      <div className={styles.checkBody}>
        <p className={styles.checkLabel}>
          <span className="sr-only">{STATUS_LABEL[check.status]}: </span>
          {check.label}
        </p>
        {check.reason ? (
          <p className={styles.checkReason}>{renderInlineText(check.reason)}</p>
        ) : null}
        {check.citations.length > 0 ? (
          <div className={styles.citations}>
            <PhilBlockCitations citations={check.citations} data-testid="phil-review-check-cite" />
          </div>
        ) : null}
      </div>
    </li>
  );
}

function StagedFix(p: {
  fix: ReviewStagedFix;
  canApprove: boolean;
  disabled: boolean;
  onApprove: () => void;
}) {
  const { fix } = p;
  return (
    <section className={styles.section} aria-label={fix.title} data-testid="phil-review-fix">
      <h4 className={styles.sectionTitle}>{fix.title}</h4>
      {fix.summary ? <p className={styles.prose}>{fix.summary}</p> : null}
      {fix.before || fix.after ? (
        <dl className={styles.diff}>
          {fix.before ? (
            <>
              <dt>Before</dt>
              <dd>{fix.before}</dd>
            </>
          ) : null}
          {fix.after ? (
            <>
              <dt>After</dt>
              <dd>{fix.after}</dd>
            </>
          ) : null}
        </dl>
      ) : null}
      {p.canApprove ? (
        <div className={styles.fixFooter}>
          <button
            type="button"
            className={styles.fixButton}
            data-testid="phil-review-fix-approve"
            disabled={p.disabled}
            onClick={p.onApprove}
          >
            Fix it
          </button>
        </div>
      ) : null}
    </section>
  );
}

export function PhilReviewChecksCard({
  card,
  view,
  onApplyActions,
  allowApply = true,
  now,
}: PhilReviewChecksCardProps) {
  const total = view.checks.length;
  const allPass = view.passCount === total;
  const percent = Math.round((view.passCount / total) * 100);
  const edited = view.author ? editedAtLabel(view.author.editedAt, now) : null;
  const { approveActions } = splitCardActions(card.actions);
  const applyDisabled = !allowApply || !onApplyActions;

  return (
    <article
      className={styles.card}
      data-testid="phil-review-checks-card"
      data-card-kind={card.kind}
      data-card-id={card.id}
    >
      <header className={styles.header}>
        <div>
          <h3 className={styles.title}>{card.title}</h3>
          {view.subject ? <p className={styles.subject}>{view.subject}</p> : null}
          {view.author ? (
            <p className={styles.byline} data-testid="phil-review-author">
              Work by <strong>{view.author.name}</strong>
              {edited ? `, ${edited}` : null}
            </p>
          ) : null}
        </div>
        <span
          className={`${styles.tally} ${allPass ? styles.tallyOk : styles.tallyWarn}`}
          data-testid="phil-review-tally"
        >
          {view.passCount} of {total} pass
        </span>
      </header>

      <div className={styles.meter} aria-hidden="true">
        <div className={styles.meterFill} style={{ width: `${percent}%` }} />
      </div>

      <ul className={styles.checks} aria-label="Checks">
        {view.checks.map((check) => (
          <CheckItem key={check.id} check={check} />
        ))}
      </ul>

      {view.fix ? (
        <StagedFix
          fix={view.fix}
          canApprove={approveActions.length > 0}
          disabled={applyDisabled}
          onApprove={() => void onApplyActions?.(approveActions, card)}
        />
      ) : null}

      {view.needsPerson.length > 0 ? (
        <section
          className={styles.section}
          aria-label="Needs a person"
          data-testid="phil-review-needs-person"
        >
          <h4 className={styles.sectionTitle}>Needs a person</h4>
          {view.needsPerson.map((item) => (
            <div key={item.label} className={styles.needsPerson} role="note">
              <UserRound size={15} aria-hidden />
              <p className={styles.prose}>
                <strong>{item.label}.</strong>
                {item.reason ? ` ${item.reason}` : null}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      <PhilBlockCitations citations={card.citations} data-testid="phil-v3-card-citations" />
    </article>
  );
}
