import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
import type { PhilCard } from '@/types/philEnvelope';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import { PhilBlockCitations } from './blocks/PhilBlockCitations';
import {
  grantCardView,
  saveOutcomeView,
  type GrantCardSection,
  type GrantSaveView,
} from './PhilGrantDecisionCard.data';
import styles from './PhilGrantDecisionCard.module.css';

export interface PhilGrantDraftLaunchDetail {
  kind: 'loi' | 'application';
  card: PhilCard;
}

export function dispatchPhilOpenDraftPanel(detail: PhilGrantDraftLaunchDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<PhilGrantDraftLaunchDetail>('phil:open-draft-panel', { detail }),
  );
}

/**
 * A grant Phil found, grouped the way a director decides: Amount, Deadlines, Who
 * can apply, Fine print, How to apply, Why it fits, then what is still unknown.
 * Every row is a fact the funder's page stated (see `PhilGrantDecisionCard.data`).
 *
 * `onSave` may resolve to a save outcome (`saveDiscoveredGrantOpportunity`); the
 * card then reports it in place. A host that binds a plain callback still works,
 * the card just has nothing to report. No `any`. No em dashes.
 */

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

function Section({ section }: { section: GrantCardSection }) {
  return (
    <section className={styles.section} aria-label={section.title}>
      <h4 className={styles.sectionTitle}>{section.title}</h4>
      {section.rows.length === 0 ? (
        <p className={styles.unstated}>Not stated on the funder&apos;s page.</p>
      ) : (
        <dl className={styles.facts}>
          {section.rows.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function PhilGrantDecisionCard({
  card,
  allowSave,
  onSave,
  now,
}: {
  card: PhilCard;
  allowSave: boolean;
  onSave?: (card: PhilCard) => unknown;
  /** Clock for "days left"; injectable for tests. */
  now?: Date;
}) {
  const [save, setSave] = React.useState<GrantSaveView | null>(null);
  const view = grantCardView(card, now ?? new Date());
  if (!view) return null;
  const sourceUrl = safeExternalHref(view.sourceUrl);
  const saved = save?.status === 'saved' || save?.status === 'already_tracked';

  const handleSave = () => {
    if (!onSave) return;
    const result = onSave(card);
    if (!isThenable(result)) return;
    setSave({ status: 'saving' });
    result.then(
      (value) => setSave(saveOutcomeView(value)),
      () => setSave({ status: 'error', message: 'Could not save. Try again.' }),
    );
  };

  const isUrgent = view.daysLeftCount !== null && view.daysLeftCount <= 14;
  const deadlineBadgeText =
    view.daysLeftCount !== null
      ? `${view.daysLeftCount} ${view.daysLeftCount === 1 ? 'day' : 'days'} left`
      : view.deadlineDisplay;

  return (
    <article className={styles.card} data-testid="phil-grant-decision-card">
      <div className={styles.topRow}>
        <span className={styles.matchPill} data-testid="phil-grant-fit-percent">
          {view.fitPercent}% match
        </span>
        <span
          className={`${styles.deadlinePill} ${isUrgent ? styles.deadlinePillUrgent : ''}`}
          data-testid="phil-grant-deadline-pill"
        >
          <Clock size={12} aria-hidden />
          {deadlineBadgeText}
        </span>
      </div>

      <div className={styles.relevanceTrack} aria-hidden="true">
        <div
          className={styles.relevanceFill}
          data-testid="phil-grant-relevance-bar"
          style={{ width: `${view.fitPercent}%` }}
        />
      </div>

      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>{view.funder}</p>
          <h3 className={styles.title}>{view.program}</h3>
        </div>
        <span className={styles.fit}>Fit: {view.fit}</span>
      </header>

      {view.eligibilityChecks.length > 0 ? (
        <div className={styles.eligList} data-testid="phil-grant-eligibility-checks">
          {view.eligibilityChecks.map((check) => (
            <div key={`${check.kind}:${check.text}`} className={styles.eligItem}>
              {check.kind === 'ok' ? (
                <CheckCircle2 size={14} className={styles.eligOkIcon} aria-hidden />
              ) : (
                <AlertTriangle size={14} className={styles.eligWarnIcon} aria-hidden />
              )}
              <span>
                <strong>{check.kind === 'ok' ? 'Verified:' : 'Watchout:'}</strong> {check.text}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {view.sections.map((section) => (
        <Section key={section.id} section={section} />
      ))}

      {view.whyItFits.length > 0 ? (
        <section className={styles.section} aria-label="Why it fits">
          <h4 className={styles.sectionTitle}>Why it fits</h4>
          {view.whyItFits.map((line) => (
            <p key={line} className={styles.prose}>
              {line}
            </p>
          ))}
        </section>
      ) : null}

      <div className={styles.verification} role="note">
        <ShieldCheck size={16} aria-hidden />
        <span>
          <strong>What you&apos;re missing:</strong>{' '}
          {view.missing ?? 'Nothing material was missing on the cited page.'}
        </span>
      </div>

      <PhilBlockCitations
        citations={card.citations}
        data-testid="phil-card-citations"
        style={{ padding: '0 1.15rem 1rem' }}
      />
      <footer className={styles.footer}>
        {sourceUrl ? (
          <a className={styles.source} href={sourceUrl} target="_blank" rel="noopener noreferrer">
            {view.sourceDomain ? `Open source: ${view.sourceDomain}` : 'Open source'}{' '}
            <ExternalLink size={14} aria-hidden />
          </a>
        ) : null}
        <span className={styles.readToday}>Read it on the funder&apos;s page today.</span>
        <button
          type="button"
          className={styles.ctaPrimary}
          data-testid="phil-grant-draft-loi"
          onClick={() => dispatchPhilOpenDraftPanel({ kind: 'loi', card })}
        >
          Draft LOI
        </button>
        <button
          type="button"
          className={styles.ctaSecondary}
          data-testid="phil-grant-start-application"
          onClick={() => dispatchPhilOpenDraftPanel({ kind: 'application', card })}
        >
          Start application
        </button>
        <button
          type="button"
          className={styles.save}
          disabled={!allowSave || !onSave || save?.status === 'saving' || saved}
          onClick={handleSave}
        >
          {save?.status === 'saving' ? 'Saving' : saved ? 'Saved' : 'Save opportunity'}
        </button>
        {save && save.status !== 'saving' ? (
          <p
            className={styles.saveStatus}
            role={save.status === 'error' ? 'alert' : 'status'}
            data-testid="phil-grant-save-status"
          >
            {save.message}
          </p>
        ) : null}
      </footer>
    </article>
  );
}

export function PhilGrantExclusionsCard({ card }: { card: PhilCard }) {
  const entries = Array.isArray(card.data?.entries)
    ? card.data.entries.filter((entry): entry is string => typeof entry === 'string')
    : [];
  const noun = entries.length === 1 ? 'opportunity' : 'opportunities';

  return (
    <details className={styles.exclusions} data-testid="phil-grant-exclusions">
      <summary>
        {entries.length} {noun} ruled out
      </summary>
      <ul>
        {entries.map((entry) => (
          <li key={entry}>{entry}</li>
        ))}
      </ul>
      <PhilBlockCitations
        citations={card.citations}
        data-testid="phil-card-citations"
        style={{ padding: '0 1rem 0.9rem' }}
      />
    </details>
  );
}
