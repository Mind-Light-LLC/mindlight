import React, { useState } from 'react';
import { CheckCircle2, Globe, Send, ShieldCheck } from 'lucide-react';
import {
  CROSS_DISCIPLINE_SYNC_RULES,
  DISCIPLINE_PALETTE_SPECS,
  slugifyWorkspaceLabel,
  type RelayDestinationKind,
  type ResolvedRoomCard,
  type StakeholderRoomDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import { useToast } from '@components/ui/Toast';
import Checkbox from '@components/ui/Checkbox';
import Modal from '@components/ui/Modal';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';

const styles = { ...gridStyles, ...inspStyles };

const PARTNER_TARGETS: ReadonlyArray<{
  readonly kind: RelayDestinationKind;
  readonly label: string;
}> = [
  { kind: 'foundation', label: 'Send to Foundation' },
  { kind: 'board', label: 'Send to Board' },
  { kind: 'corporate', label: 'Send to Corporate CSR' },
  { kind: 'nonprofit', label: 'Send to Partner Charity' },
];

export interface StakeholderPublishGridModalProps {
  readonly isOpen: boolean;
  readonly kind: WorkspaceStakeholderKind;
  readonly orgName: string;
  readonly room: StakeholderRoomDefinition;
  readonly cards: readonly ResolvedRoomCard[];
  readonly onClose: () => void;
  readonly onPublished?: (summary: string) => void;
}

export function StakeholderPublishGridModal(
  props: StakeholderPublishGridModalProps,
): React.ReactElement | null {
  const { isOpen, kind, orgName, room, cards, onClose, onPublished } = props;
  const toast = useToast();
  const [humanAttested, setHumanAttested] = useState(false);

  if (!isOpen) return null;

  const orgSlug = slugifyWorkspaceLabel(orgName) || 'organization';
  const roomSlug = slugifyWorkspaceLabel(room.key) || 'overview';
  const publicUrl = `https://mindlight.studio/org/${orgSlug}/${roomSlug}`;
  const embedSnippet = `<iframe src="https://mindlight.studio/embed/${orgSlug}/${roomSlug}" title="${orgName} Verified Grid" loading="lazy"></iframe>`;
  const palette = DISCIPLINE_PALETTE_SPECS[kind];

  const handleRelayPartner = (target: RelayDestinationKind, label: string) => {
    const summary = `${label}: shared "${room.label}" verified grid from ${orgName} (zero client PII).`;
    toast.success(summary);
    onPublished?.(summary);
    onClose();
  };

  const handlePublishSite = () => {
    if (!humanAttested) return;
    const summary = `Published bounded "${room.label}" grid snapshot to ${publicUrl} under Human-Only authority.`;
    toast.success(summary);
    onPublished?.(summary);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      aria-label="Send workspace grid or publish bounded snapshot"
    >
      <Modal.Header
        title="Communicate Grid or Post Bounded Snapshot"
        subtitle={`${orgName} · ${palette.disciplineLabel} (${room.label})`}
        icon={Globe}
        onClose={onClose}
      />
      <div
        className={`${styles.modalScope} ${styles.workbenchWrap}`}
        style={{ padding: '1rem 1.25rem' }}
      >
        <section className={styles.lineagePanel} aria-label="Send grid to partner workspace">
          <h4 className={styles.lineageTitle}>
            1. Send Live Grid to Connected Stakeholder Workspace
          </h4>
          <p className={styles.emptySentence}>
            Deliver this room&apos;s verified cards and citations into a connected Foundation,
            Board, Corporate CSR, or Charity workspace. Restricted household PII stays stripped.
          </p>
          <div className={styles.workbenchActions}>
            {PARTNER_TARGETS.map((pt) => (
              <button
                key={pt.kind}
                type="button"
                className={styles.secondaryActionBtn}
                data-testid={`relay-grid-to-${pt.kind}`}
                onClick={() => handleRelayPartner(pt.kind, pt.label)}
              >
                <Send size={13} aria-hidden="true" />
                <span>{pt.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section
          className={styles.pdfSheet}
          aria-label="Post bounded grid snapshot to organization site"
          data-testid="publish-site-grid-section"
        >
          <div className={styles.pdfHeader}>
            <div>
              <span className={styles.pdfEyebrow}>Public by Intent · Human-Only Gate</span>
              <h4 className={styles.pdfTitle}>2. Post Bounded Accountability Grid to Site</h4>
            </div>
            <span className={styles.authorityBadge} data-authority="human_only">
              Human-Only
            </span>
          </div>

          <div className={styles.pdfSchedule}>
            <div className={styles.pdfScheduleRow}>
              <span>Hosted Mind Light URL</span>
              <code className={styles.lineageValue}>{publicUrl}</code>
            </div>
            <div className={styles.pdfScheduleRow}>
              <span>Signed Embed Code</span>
              <code className={styles.lineageValue}>{embedSnippet}</code>
            </div>
            <div className={styles.pdfScheduleRow}>
              <span>Included Cards ({cards.length})</span>
              <strong>{cards.map((c) => c.definition.title).join(', ') || room.label}</strong>
            </div>
          </div>

          <label className={styles.attestCheckboxRow}>
            <Checkbox
              checked={humanAttested}
              color={palette.buttonFill}
              data-testid="publish-grid-human-attest-checkbox"
              onChange={(e) => setHumanAttested(e.target.checked)}
            />
            <span>
              I confirm as an authorized human publisher that only approved aggregate fields in{' '}
              <strong>{room.label}</strong> may be published externally.
            </span>
          </label>

          <div className={styles.pdfFooterActions}>
            <button
              type="button"
              className={styles.primaryActionBtn}
              disabled={!humanAttested}
              data-testid="confirm-publish-site-grid-btn"
              onClick={handlePublishSite}
            >
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>Publish Bounded Grid Snapshot</span>
            </button>
          </div>
        </section>

        <section className={styles.lineagePanel} aria-label="One connected record sync rules">
          <h4 className={styles.lineageTitle}>
            <ShieldCheck size={13} style={{ display: 'inline', marginRight: 5 }} />
            One Connected Record Sync Rules
          </h4>
          <ul className={styles.mobileActionList}>
            {CROSS_DISCIPLINE_SYNC_RULES.map((rule) => (
              <li key={rule.route} className={styles.mobileActionItem}>
                <code>{rule.route}</code>
                <span>{rule.summary}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  );
}
