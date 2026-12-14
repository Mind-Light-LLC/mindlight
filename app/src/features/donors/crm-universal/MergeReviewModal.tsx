import React from 'react';
import { GitMerge } from 'lucide-react';
import { Badge, Modal } from '@components/ui';
import { GlassButton } from '@components/ui/glass';
import Input from '@components/ui/Input';
import { DONORS_ACCENT } from '../donorsAccent';
import { formatTextOrNotRecorded } from './crmUniversalFormat';
import type { DuplicateMergeCandidate } from './DonorDuplicateMergeQueue';
import styles from './crmUniversal.module.css';

interface MergeReviewModalProps {
  candidate: DuplicateMergeCandidate | null;
  mergeReason: string;
  submitting: boolean;
  onChangeReason: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function MergeReviewModal({
  candidate,
  mergeReason,
  submitting,
  onChangeReason,
  onClose,
  onConfirm,
}: MergeReviewModalProps): JSX.Element {
  return (
    <Modal isOpen={Boolean(candidate)} onClose={() => !submitting && onClose()} size="md">
      <Modal.Header
        title="Review duplicate merge"
        icon={GitMerge}
        onClose={() => !submitting && onClose()}
      />
      <Modal.Body>
        {candidate && (
          <div className={styles.listStack}>
            <p className={styles.subtitle}>
              The surviving record stays active and the duplicate is archived with a full snapshot
              so you can undo this merge at any time.
            </p>
            <div className={styles.compareGrid}>
              <div className={styles.compareCard}>
                <Badge variant="success" size="xs">
                  Keep active
                </Badge>
                <strong>{candidate.survivor.displayName}</strong>
                <ul className={styles.fieldList}>
                  <li className={styles.fieldItem}>
                    <span className={styles.fieldKey}>Email</span>
                    <span className={styles.fieldVal}>
                      {formatTextOrNotRecorded(candidate.survivor.email)}
                    </span>
                  </li>
                  <li className={styles.fieldItem}>
                    <span className={styles.fieldKey}>Phone</span>
                    <span className={`${styles.fieldVal} ${styles.tabular}`}>
                      {formatTextOrNotRecorded(candidate.survivor.phone)}
                    </span>
                  </li>
                  <li className={styles.fieldItem}>
                    <span className={styles.fieldKey}>Location</span>
                    <span className={styles.fieldVal}>
                      {formatTextOrNotRecorded(candidate.survivor.cityState)}
                    </span>
                  </li>
                </ul>
              </div>
              <div className={styles.compareCard}>
                <Badge variant="warning" size="xs">
                  Archive duplicate
                </Badge>
                <strong>{candidate.duplicate.displayName}</strong>
                <ul className={styles.fieldList}>
                  <li className={styles.fieldItem}>
                    <span className={styles.fieldKey}>Email</span>
                    <span className={styles.fieldVal}>
                      {formatTextOrNotRecorded(candidate.duplicate.email)}
                    </span>
                  </li>
                  <li className={styles.fieldItem}>
                    <span className={styles.fieldKey}>Phone</span>
                    <span className={`${styles.fieldVal} ${styles.tabular}`}>
                      {formatTextOrNotRecorded(candidate.duplicate.phone)}
                    </span>
                  </li>
                  <li className={styles.fieldItem}>
                    <span className={styles.fieldKey}>Location</span>
                    <span className={styles.fieldVal}>
                      {formatTextOrNotRecorded(candidate.duplicate.cityState)}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
            <Input
              label="Audit reason"
              value={mergeReason}
              onChange={(event) => onChangeReason(event.target.value)}
              placeholder="Explain why these two records represent the same donor"
              required
            />
          </div>
        )}
      </Modal.Body>
      <Modal.Footer align="end">
        <div className={styles.actionsRow}>
          <GlassButton tone="clear" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </GlassButton>
          <GlassButton
            tone="accent"
            accentHex={DONORS_ACCENT}
            size="sm"
            disabled={submitting}
            onClick={onConfirm}
            data-testid="confirm-merge-button"
          >
            {submitting ? 'Merging...' : 'Approve merge'}
          </GlassButton>
        </div>
      </Modal.Footer>
    </Modal>
  );
}
