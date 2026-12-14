import React, { useEffect, useId, useRef, useState } from 'react';
import { MessageSquareText, Sparkles } from 'lucide-react';
import { TERMS_ROUTE } from '@lib/legal/legalVersions';
import { SettingsCtaButton } from '../components/settingsUi/SettingsCtaButton';
import { SettingsGroup } from '../shell/SettingsGroup';
import { PackPreview } from './PackPreview';
import { RemovedList } from './RemovedList';
import { ReviewConfirmations } from './ReviewConfirmations';
import { ReviewStepper } from './ReviewStepper';
import { getReviewActions } from './reviewStatusModel';
import {
  STORE_SHARING_COPY,
  describeProvenance,
  describeReviewSub,
  formatShortUtcDate,
} from './storeSharingCopy';
import type {
  SharedWorkspaceSummary,
  StorePublishReview,
  StoreSharingAssertions,
} from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface PublishReviewPanelProps {
  workspace: SharedWorkspaceSummary;
  review: StorePublishReview;
  neverListPublicly: boolean;
  canManage: boolean;
  busy: boolean;
  onSubmit: (assertions: { noClientInfo: true; acceptedTerms: true }) => void;
  onWithdraw: () => void;
  onOpenWorkspace: (railId: string) => void;
  id: string;
}

const INITIAL_ASSERTIONS: StoreSharingAssertions = {
  noClientInfo: false,
  acceptedTerms: false,
};

export const PublishReviewPanel: React.FC<PublishReviewPanelProps> = ({
  workspace,
  review,
  neverListPublicly,
  canManage,
  busy,
  onSubmit,
  onWithdraw,
  onOpenWorkspace,
  id,
}) => {
  const [localAssertions, setLocalAssertions] =
    useState<StoreSharingAssertions>(INITIAL_ASSERTIONS);
  const [notesOpen, setNotesOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const prevWorkspaceIdRef = useRef<string>(workspace.id);
  const notesRegionId = useId();

  useEffect(() => {
    if (prevWorkspaceIdRef.current !== workspace.id) {
      prevWorkspaceIdRef.current = workspace.id;
      setLocalAssertions(INITIAL_ASSERTIONS);
      setNotesOpen(false);
      headingRef.current?.focus();
    }
  }, [workspace.id]);

  const isDraft = workspace.status === 'draft';
  const displayedAssertions: StoreSharingAssertions = isDraft
    ? localAssertions
    : { noClientInfo: true, acceptedTerms: true };

  const actions = getReviewActions({
    status: workspace.status,
    blockerCount: review.blockers.length,
    assertions: displayedAssertions,
    neverListPublicly,
    canManage,
    busy,
  });

  const notes = review.reviewNotes ?? [];

  const handlePrimaryClick = () => {
    if (actions.primaryKind === 'notes') {
      setNotesOpen((prev) => !prev);
      return;
    }
    if (displayedAssertions.noClientInfo && displayedAssertions.acceptedTerms) {
      onSubmit({ noClientInfo: true, acceptedTerms: true });
    }
  };

  return (
    <SettingsGroup tone="raised" flush>
      <section
        id={id}
        aria-label={`${workspace.name} publish review`}
        className={styles.reviewSection}
      >
        <div className={styles.reviewHeader}>
          <h3 ref={headingRef} tabIndex={-1} className={styles.reviewHeading}>
            {STORE_SHARING_COPY.reviewTitle}
          </h3>
          <p className={styles.reviewSub}>{describeReviewSub(review.packName)}</p>
        </div>

        <ReviewStepper status={workspace.status} />

        <div className={styles.reviewGrid}>
          <div className={styles.reviewColumn}>
            <PackPreview review={review} iconId={workspace.iconId} colorId={workspace.colorId} />
          </div>

          <div className={styles.reviewColumn}>
            <RemovedList items={review.removed} />

            <p className={styles.provenance}>
              <Sparkles size={12} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{describeProvenance(review.philCheck)}</span>
            </p>

            {actions.showBlockers ? (
              <div className={styles.blockersBox}>
                <h4 className={styles.blockersTitle}>{STORE_SHARING_COPY.blockersHeading}</h4>
                <ul className={styles.blockersList}>
                  {review.blockers.map((blocker) => (
                    <li key={blocker.id} className={styles.blockerItem}>
                      <div>
                        <div className={styles.blockerHeading}>{blocker.title}</div>
                        <p className={styles.blockerDetail}>{blocker.detail}</p>
                      </div>
                      {workspace.railId ? (
                        <SettingsCtaButton
                          variant="secondary"
                          size="compact"
                          className={styles.focusable}
                          style={{ padding: '5px 11px', fontSize: '12px', flexShrink: 0 }}
                          onClick={() => onOpenWorkspace(workspace.railId as string)}
                        >
                          {STORE_SHARING_COPY.openWorkspaceButton}
                        </SettingsCtaButton>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {actions.showConfirmations ? (
              <ReviewConfirmations
                values={displayedAssertions}
                onChange={setLocalAssertions}
                locked={actions.confirmationsLocked}
                termsHref={TERMS_ROUTE}
                confirmedAt={review.philCheck.confirmedAt}
              />
            ) : null}

            <div className={styles.reviewFooter}>
              <p className={styles.footerHint}>{actions.hint}</p>
              <div className={styles.footerButtons}>
                {actions.secondaryLabel ? (
                  <SettingsCtaButton
                    variant="secondary"
                    size="compact"
                    disabled={busy || !canManage}
                    className={styles.focusable}
                    style={{ padding: '7px 14px', fontSize: '12.5px', fontWeight: 700 }}
                    onClick={onWithdraw}
                  >
                    {actions.secondaryLabel}
                  </SettingsCtaButton>
                ) : null}
                <SettingsCtaButton
                  variant="primary"
                  size="compact"
                  disabled={actions.primaryDisabled}
                  icon={
                    actions.primaryKind === 'notes' ? (
                      <MessageSquareText size={14} aria-hidden="true" />
                    ) : undefined
                  }
                  aria-expanded={actions.primaryKind === 'notes' ? notesOpen : undefined}
                  aria-controls={actions.primaryKind === 'notes' ? notesRegionId : undefined}
                  className={styles.focusable}
                  style={{ padding: '7px 14px', fontSize: '12.5px', fontWeight: 700 }}
                  onClick={handlePrimaryClick}
                >
                  {actions.primaryLabel}
                </SettingsCtaButton>
              </div>

              {actions.primaryKind === 'notes' && notesOpen ? (
                <div id={notesRegionId} className={styles.notesRegion}>
                  {notes.length === 0 ? (
                    <span>{STORE_SHARING_COPY.reviewNotesEmpty}</span>
                  ) : (
                    <ul className={styles.notesList}>
                      {notes.map((note) => (
                        <li key={note.id}>
                          <span className={styles.noteAuthor}>
                            {`${note.author} (${formatShortUtcDate(note.at)})`}
                          </span>
                          <p className={styles.noteText}>{note.text}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </SettingsGroup>
  );
};
