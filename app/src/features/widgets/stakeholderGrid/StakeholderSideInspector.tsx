import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, FileText, Send, ShieldCheck } from 'lucide-react';
import {
  DISCIPLINE_AUTHORITY_LABELS,
  DISCIPLINE_PALETTE_SPECS,
  resolveCardAuthority,
  resolveCardDefaultRelay,
  resolveCardDocumentSpec,
  type RelayDestinationKind,
  type StakeholderCardDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { SealedPacketSendDrawer } from '@features/network';
import { PacketPreviewSheet } from '@lib/export/PacketPreviewSheet';
import type { CardPopupFilter } from '../grid/cardCapture';
import {
  StakeholderAuditTrailPanel,
  StakeholderRelayPanel,
  StakeholderSealedRelayBox,
  buildInspectorPacketMetadata,
  buildInspectorPacketSections,
} from './StakeholderInspectorPanels';
import { StakeholderRecordsTable } from './StakeholderRecordsTable';
import { useSealedPacketRelay } from './useSealedPacketRelay';
import type { StakeholderCardResolvedData } from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';
import paletteStyles from './stakeholderPalette.module.css';

const styles = { ...gridStyles, ...inspStyles };

export type SideInspectorTab = 'records' | 'pdf' | 'relay' | 'audit';

const TOOL_SPECS = [
  { id: 'pdf', label: 'Export', Icon: FileText },
  { id: 'relay', label: 'Share', Icon: Send },
  { id: 'audit', label: 'Audit', Icon: ShieldCheck },
] as const;

export interface StakeholderRelayEvent {
  readonly cardKey: string;
  readonly cardTitle: string;
  readonly documentTitle: string;
  readonly destination: RelayDestinationKind;
  readonly note: string;
  readonly sentAtIso: string;
}

export interface StakeholderSideInspectorProps {
  readonly kind: WorkspaceStakeholderKind;
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData | null;
  readonly orgName: string;
  readonly nonprofitId?: string | null;
  readonly initialTab?: SideInspectorTab;
  readonly initialFilter?: CardPopupFilter;
  readonly topActions?: React.ReactNode;
  readonly extraPanels?: React.ReactNode;
  readonly onRelaySent?: (event: StakeholderRelayEvent) => void;
  readonly onOpenGridPublisher?: () => void;
}

export function StakeholderSideInspector(props: StakeholderSideInspectorProps): React.ReactElement {
  const { kind, card, data, orgName, topActions, extraPanels, onRelaySent, onOpenGridPublisher } =
    props;
  const principalCtx = useStakeholderPrincipal();
  const resolvedNonprofitId =
    props.nonprofitId ??
    principalCtx.targetNonprofitId ??
    principalCtx.activePrincipal?.id ??
    principalCtx.workspaceScopeId ??
    orgName;

  const [activeTab, setActiveTab] = useState<SideInspectorTab>(props.initialTab ?? 'records');
  const authority = resolveCardAuthority(card);
  const authInfo = DISCIPLINE_AUTHORITY_LABELS[authority];
  const disciplineLabel = DISCIPLINE_PALETTE_SPECS[kind]?.disciplineLabel ?? 'Workspace';
  const docSpec = resolveCardDocumentSpec(card, orgName);
  const [attested, setAttested] = useState(false);
  const [destination, setDestination] = useState<RelayDestinationKind>(() =>
    resolveCardDefaultRelay(kind, card),
  );
  const [coverNote, setCoverNote] = useState(
    `Sharing verified ${card.title} packet from ${orgName} with live record citations.`,
  );

  useEffect(() => {
    setActiveTab(props.initialTab ?? 'records');
  }, [card.key, props.initialTab]);

  const sealedRelay = useSealedPacketRelay({
    enabled: activeTab === 'relay',
    nonprofitId: resolvedNonprofitId,
    onPacketSent: (receipt, note) => {
      setAttested(true);
      onRelaySent?.({
        cardKey: card.key,
        cardTitle: card.title,
        documentTitle: docSpec.title,
        destination,
        note,
        sentAtIso: receipt.sentAt,
      });
    },
  });

  const packetMetadata = useMemo(
    () =>
      buildInspectorPacketMetadata(disciplineLabel, attested ? 'Signed' : authInfo.short, orgName),
    [attested, authInfo.short, disciplineLabel, orgName],
  );
  const packetSections = useMemo(
    () => buildInspectorPacketSections(card, data, docSpec.clause),
    [card, data, docSpec.clause],
  );
  const letterheadSource = useMemo(() => ({ name: orgName }), [orgName]);

  const handleRelaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (destination === 'public_site_grid' && onOpenGridPublisher) {
      onOpenGridPublisher();
      return;
    }
    setAttested(true);
    onRelaySent?.({
      cardKey: card.key,
      cardTitle: card.title,
      documentTitle: docSpec.title,
      destination,
      note: coverNote.trim(),
      sentAtIso: new Date().toISOString(),
    });
  };

  return (
    <div
      className={`${styles.workbenchWrap} ${paletteStyles.palette}`}
      data-testid={`workbench-${card.key}`}
    >
      <div
        role="toolbar"
        aria-label="Card export, sharing, and audit tools"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          {activeTab !== 'records' ? (
            <button
              type="button"
              className={styles.secondaryActionBtn}
              data-testid="inspector-tab-records"
              onClick={() => setActiveTab('records')}
            >
              <ArrowLeft size={13} aria-hidden="true" />
              <span>Back to records</span>
            </button>
          ) : null}
          {topActions}
        </div>

        <div
          style={{
            display: 'inline-flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.4rem',
            marginLeft: 'auto',
          }}
        >
          {TOOL_SPECS.map(({ id, label, Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                className={styles.secondaryActionBtn}
                data-testid={`inspector-tab-${id}`}
                onClick={() => setActiveTab(selected ? 'records' : id)}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === 'records' ? (
        <StakeholderRecordsTable
          card={card}
          data={data}
          orgName={orgName}
          initialFilter={props.initialFilter}
        />
      ) : null}

      {activeTab === 'pdf' ? (
        <section
          className={styles.pdfSheet}
          aria-label="In-place report and PDF preview"
          data-testid="inspector-pdf-pane"
        >
          <div className={styles.pdfClauseBox} data-testid="inspector-pdf-clause">
            <strong>Verified clause and provenance:</strong> {docSpec.clause}
          </div>

          <PacketPreviewSheet
            title={docSpec.title}
            subtitle={`${disciplineLabel} · Governed Document`}
            metadata={packetMetadata}
            sections={packetSections}
            letterheadSource={letterheadSource}
            attested={attested}
          />

          <div className={styles.pdfFooterActions}>
            {authority !== 'auto' && !attested ? (
              <button
                type="button"
                className={styles.primaryActionBtn}
                data-testid="inspector-attest-btn"
                onClick={() => setAttested(true)}
              >
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>
                  {authority === 'human_only'
                    ? 'Human-Only Attest & Sign'
                    : 'Approve Staged Packet'}
                </span>
              </button>
            ) : null}
            <button
              type="button"
              className={styles.secondaryActionBtn}
              data-testid="inspector-jump-relay-btn"
              onClick={() => setActiveTab('relay')}
            >
              <Send size={13} aria-hidden="true" />
              <span>Send or Post Grid</span>
            </button>
          </div>
        </section>
      ) : null}

      {activeTab === 'relay' ? (
        <>
          <StakeholderSealedRelayBox
            partnerCount={sealedRelay.partnerRooms.length}
            receipts={sealedRelay.receipts}
            revokingThreadId={sealedRelay.revokingThreadId}
            onOpenDrawer={sealedRelay.openDrawer}
            onRevokeAccess={sealedRelay.revokePacket}
          />

          <StakeholderRelayPanel
            destination={destination}
            coverNote={coverNote}
            onChangeDestination={setDestination}
            onChangeCoverNote={setCoverNote}
            onSubmit={handleRelaySubmit}
          />

          {sealedRelay.drawerOpen ? (
            <SealedPacketSendDrawer
              open
              nonprofitId={resolvedNonprofitId}
              organizationName={orgName}
              packetTitle={docSpec.title}
              partnerRooms={sealedRelay.partnerRooms}
              receipts={sealedRelay.receipts}
              isSending={sealedRelay.isSending}
              revokingThreadId={sealedRelay.revokingThreadId}
              errorMessage={sealedRelay.errorMessage}
              onSendPacket={sealedRelay.sendPacket}
              onRevokeAccess={sealedRelay.revokePacket}
              onClose={sealedRelay.closeDrawer}
            />
          ) : null}
        </>
      ) : null}

      {activeTab === 'audit' ? (
        <StakeholderAuditTrailPanel kind={kind} card={card} authority={authority} />
      ) : null}

      {extraPanels}
    </div>
  );
}
