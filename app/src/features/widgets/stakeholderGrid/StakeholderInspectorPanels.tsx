import React from 'react';
import { Send, ShieldCheck, Smartphone } from 'lucide-react';
import {
  DISCIPLINE_AUTHORITY_LABELS,
  DISCIPLINE_MOBILE_ACTIONS,
  RELAY_DESTINATION_OPTIONS,
  type DisciplineAuthority,
  type RelayDestinationKind,
  type StakeholderCardDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import {
  REDACTION_LOCK_EXCLUSIONS,
  type SealedPacketReceipt,
} from '@api/domains/network/magicPacketApi';
import CustomSelect from '@components/ui/CustomSelect';
import { SealedPacketReceiptList } from '@features/network';
import type { PacketPreviewMetadata, PacketPreviewSection } from '@lib/export/PacketPreviewSheet';
import {
  resolvePlainProvenanceLabel,
  type StakeholderCardResolvedData,
} from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';

const styles = { ...gridStyles, ...inspStyles };

export function buildInspectorPacketMetadata(
  disciplineLabel: string,
  authorityLabel: string,
  orgName: string,
): PacketPreviewMetadata[] {
  return [
    { label: 'Discipline', value: disciplineLabel },
    { label: 'Authority', value: authorityLabel },
    { label: 'Organization', value: orgName },
  ];
}

export function buildInspectorPacketSections(
  card: StakeholderCardDefinition,
  data: StakeholderCardResolvedData | null,
  clause: string,
): PacketPreviewSection[] {
  const scheduleSection: PacketPreviewSection =
    data && !data.isEmpty
      ? {
          id: 'schedule',
          heading: 'Verified Schedule',
          rows: [
            {
              label: 'Headline figure',
              value: data.headlineValue
                ? `${data.headlineValue}${data.headlineUnit ? ` ${data.headlineUnit}` : ''}`
                : null,
            },
            ...(data.subline ? [{ label: 'Context', value: data.subline }] : []),
            ...data.citation.fields.map((field) => ({
              label: field.label,
              value: field.value || null,
            })),
          ],
        }
      : {
          id: 'schedule',
          heading: 'Verified Schedule',
          emptyNote: `Not recorded yet. Connect a data source or add records for ${card.title.toLowerCase()} to populate live figures inside this packet.`,
        };

  return [
    scheduleSection,
    {
      id: 'provenance',
      heading: 'Governance and Provenance',
      body: clause,
    },
  ];
}

export function StakeholderSealedRelayBox(props: {
  readonly partnerCount: number;
  readonly receipts: readonly SealedPacketReceipt[];
  readonly revokingThreadId: string | null;
  readonly onOpenDrawer: () => void;
  readonly onRevokeAccess: (receipt: SealedPacketReceipt) => Promise<void> | void;
}): React.ReactElement {
  const { partnerCount, receipts, revokingThreadId, onOpenDrawer, onRevokeAccess } = props;

  return (
    <section
      className={styles.lineagePanel}
      aria-label="Sealed packet handoff and delivery trail"
      data-testid="inspector-sealed-relay-box"
    >
      <div className={styles.pdfHeader}>
        <div>
          <span className={styles.pdfEyebrow}>Zero-Signup Magic Packet Relay</span>
          <h4 className={styles.lineageTitle}>Sealed Packet Handoff</h4>
        </div>
        <button
          type="button"
          className={styles.primaryActionBtn}
          data-testid="inspector-open-sealed-drawer-btn"
          onClick={onOpenDrawer}
        >
          <Send size={13} aria-hidden="true" />
          <span>Send Sealed Packet</span>
        </button>
      </div>

      <div className={styles.pdfClauseBox} role="note" data-testid="inspector-redaction-lock-strip">
        <ShieldCheck
          size={13}
          aria-hidden="true"
          style={{ display: 'inline', marginRight: 5, verticalAlign: '-2px' }}
        />
        <strong>Redaction lock active:</strong> {REDACTION_LOCK_EXCLUSIONS}.{' '}
        {partnerCount > 0
          ? `${partnerCount} connected partner ${partnerCount === 1 ? 'room' : 'rooms'} ready, or send via external email.`
          : 'Send via zero-signup external email link.'}
      </div>

      <SealedPacketReceiptList
        receipts={receipts}
        revokingThreadId={revokingThreadId}
        onRevokeAccess={onRevokeAccess}
      />
    </section>
  );
}

function formatHumanAccessRule(rawRule: string): string {
  return rawRule
    .replace(/\bUPDATE and DELETE by RLS\b/gi, 'modification or deletion')
    .replace(/\bRLS\b/g, 'access controls')
    .trim();
}

export function StakeholderRelayPanel(props: {
  readonly destination: RelayDestinationKind;
  readonly coverNote: string;
  readonly onChangeDestination: (next: RelayDestinationKind) => void;
  readonly onChangeCoverNote: (next: string) => void;
  readonly onSubmit: (e: React.FormEvent) => void;
}): React.ReactElement {
  const { destination, coverNote, onChangeDestination, onChangeCoverNote, onSubmit } = props;
  const selectedOption =
    RELAY_DESTINATION_OPTIONS.find((opt) => opt.kind === destination) ??
    RELAY_DESTINATION_OPTIONS[0];
  const selectedAuthorityLabel = DISCIPLINE_AUTHORITY_LABELS[selectedOption.authority].short;

  return (
    <form
      onSubmit={onSubmit}
      className={styles.lineagePanel}
      aria-label="Cross-discipline relay and grid publisher"
      data-testid="inspector-relay-pane"
    >
      <h4 className={styles.lineageTitle}>Share Across Stakeholders or Post Grid</h4>
      <label className={styles.relayFieldLabel}>
        <span>Destination stakeholder or public surface</span>
        <CustomSelect
          aria-label="Destination stakeholder"
          value={destination}
          onChange={(e) => onChangeDestination(e.target.value as RelayDestinationKind)}
          options={RELAY_DESTINATION_OPTIONS.map((opt) => ({
            value: opt.kind,
            label: opt.label,
          }))}
        />
      </label>

      <label className={styles.relayFieldLabel}>
        <span>Provenance cover note</span>
        <textarea
          rows={2}
          className={styles.relayTextarea}
          value={coverNote}
          onChange={(e) => onChangeCoverNote(e.target.value)}
        />
      </label>

      <div className={styles.pdfClauseBox} data-testid="inspector-relay-redaction">
        <strong>Boundary guard ({selectedAuthorityLabel}):</strong>{' '}
        {selectedOption.redactionGuarantee}
      </div>

      <div className={styles.pdfFooterActions}>
        <button
          type="submit"
          className={styles.primaryActionBtn}
          data-testid="inspector-send-relay-btn"
        >
          <Send size={13} aria-hidden="true" />
          <span>
            {destination === 'public_site_grid'
              ? 'Preview & Post Site Grid'
              : 'Approve & Share Packet'}
          </span>
        </button>
      </div>
    </form>
  );
}

export function StakeholderAuditTrailPanel(props: {
  readonly kind: WorkspaceStakeholderKind;
  readonly card: StakeholderCardDefinition;
  readonly authority: DisciplineAuthority;
}): React.ReactElement {
  const { kind, card, authority } = props;
  const authInfo = DISCIPLINE_AUTHORITY_LABELS[authority];
  const mobileActions = DISCIPLINE_MOBILE_ACTIONS[kind] ?? [];
  const plainSource = resolvePlainProvenanceLabel(card);
  const plainAccessRule = formatHumanAccessRule(card.lineage.rlsRule);

  return (
    <section
      className={styles.lineagePanel}
      aria-label="Authority, provenance, and audit trail"
      data-testid="inspector-audit-pane"
    >
      <div className={styles.pdfSchedule}>
        <div className={styles.pdfScheduleRow}>
          <span>Authority tier</span>
          <strong>
            {authInfo.short} ({authInfo.detail})
          </strong>
        </div>
        <div className={styles.pdfScheduleRow}>
          <span>Record source</span>
          <strong>{plainSource}</strong>
        </div>
        <div className={styles.pdfScheduleRow}>
          <span>Access protection</span>
          <strong>{plainAccessRule}</strong>
        </div>
        <div className={styles.pdfScheduleRow}>
          <span>Jurisdiction packs</span>
          <strong>US-FED (IRS Pub 78 / 1771) · US-CA (AB 488 / RRF-1)</strong>
        </div>
        <div className={styles.pdfScheduleRow}>
          <span>Confidentiality boundary</span>
          <strong>Restricted people records isolated by organization access controls</strong>
        </div>
      </div>

      {mobileActions.length > 0 ? (
        <div className={styles.mobileCompanionBox}>
          <h5 className={styles.lineageTitle}>
            <Smartphone size={12} style={{ display: 'inline', marginRight: 5 }} />
            iPhone iMessage &amp; Apple Wallet Companion Actions
          </h5>
          <ul className={styles.mobileActionList}>
            {mobileActions.map((ma) => (
              <li key={ma.id} className={styles.mobileActionItem}>
                <span>{ma.title}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
