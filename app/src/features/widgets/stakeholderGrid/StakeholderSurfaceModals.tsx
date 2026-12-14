import React from 'react';
import {
  resolveRoomDisciplineCssVars,
  type CardLayoutInput,
  type ResolvedRoomCard,
  type StakeholderCardDefinition,
  type StakeholderCustomWorkspace,
  type StakeholderRoomDefinition,
  type TeamVolunteerShiftHold,
  type WorkspaceStakeholderKind,
} from '@api';
import Modal from '@components/ui/Modal';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { PhilStakeholderRole } from '@features/phil';
import { inferWorkspaceVisualIdentity, workspaceColorById } from '@lib/workspaceVisualIdentity';
import { V8CardTray } from '../grid/V8CardTray';
import type { CardPopupFilter } from '../grid/cardCapture';
import cardGridStyles from '../grid/cardGrid.module.css';
import { cardViewerForRole } from '../grid/cardVisibility';
import v8Chrome from '../grid/v8Chrome.module.css';
import { BeneficiaryPortalSection } from './BeneficiaryPortalSection';
import { StakeholderCardWorkbookPopup } from './StakeholderCardWorkbookPopup';
import { StakeholderPublishGridModal } from './StakeholderPublishGridModal';
import type { SideInspectorTab, StakeholderRelayEvent } from './StakeholderSideInspector';
import { StakeholderDayZeroSetupSection } from './StakeholderSurfaceParts';
import {
  deriveStakeholderCardData,
  type StakeholderRoomLiveBundle,
} from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';

const styles = { ...gridStyles, ...inspStyles };

const EMPTY_WELL_STYLE: React.CSSProperties = {
  gridColumn: '1 / -1',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  textAlign: 'center',
  gap: 6,
  padding: '32px 24px',
  borderRadius: 20,
  border: '1px dashed var(--v8-border-strong)',
  background: 'var(--v8-card-bg)',
};

export function StakeholderEmptyWorkspaceWell(props: { roomLabel: string }): React.ReactElement {
  return (
    <section
      aria-label={`${props.roomLabel} workspace`}
      data-testid="stakeholder-empty-workspace-well"
      style={EMPTY_WELL_STYLE}
    >
      <h2 className={styles.emptyHeading}>No action cards yet</h2>
      <p className={styles.emptySentence}>
        Action cards for {props.roomLabel} will be added here over time.
      </p>
    </section>
  );
}

export function StakeholderSurfaceStatusView(props: {
  loading: boolean;
  errorMessage?: string;
  roomLabel: string;
  disciplineStyle: React.CSSProperties;
  onRetry: () => void;
}): React.ReactElement {
  return (
    <div
      className={styles.surface}
      style={props.disciplineStyle}
      data-testid={props.loading ? 'stakeholder-workspace-loading' : 'stakeholder-workspace-error'}
    >
      {props.loading ? (
        <SurfaceState state="loading" shape="body" lines={4} label={`Loading ${props.roomLabel}`} />
      ) : (
        <SurfaceState
          state="error"
          message={props.errorMessage ?? 'Load failed'}
          retry={props.onRetry}
        />
      )}
    </div>
  );
}

const BENEFICIARY_ROOM_COLOR_IDS: Readonly<Record<string, string>> = {
  appointments: 'events',
  pantry: 'programs',
  programs: 'programs',
  documents: 'programs',
};

function resolveWorkspaceColorCssVars(
  colorId: string,
  scene: 'morning' | 'evening',
  baseVars: Record<string, string>,
): Record<string, string> {
  const c = workspaceColorById(colorId);
  const isEvening = scene === 'evening';
  const accent = isEvening ? c.eveningHex : c.morningHex;
  const ink = isEvening ? c.eveningHex : c.badgeHex;
  const deep = isEvening ? c.eveningHex : c.deepHex;
  const soft = `color-mix(in srgb, ${accent} ${Math.round(c.softAlpha * 100)}%, transparent)`;
  return {
    ...baseVars,
    '--wg-accent': accent,
    '--wg-accent-ink': ink,
    '--wg-accent-deep': deep,
    '--wg-accent-soft': soft,
    '--v8-accent': ink,
    '--v8-accent-soft': soft,
    '--ml-workspace-accent': accent,
    '--ml-workspace-accent-ink': ink,
    '--ml-discipline-spec-hex': c.eveningHex,
    '--ml-discipline-fill': c.badgeHex,
  };
}

export function resolveStakeholderDisciplineStyle(params: {
  kind: WorkspaceStakeholderKind;
  roomKey: string;
  scene: 'morning' | 'evening';
  displayOrgName: string;
  customWorkspaceId?: string | null;
  customWorkspaces: readonly StakeholderCustomWorkspace[];
}): React.CSSProperties {
  const { kind, roomKey, scene, displayOrgName, customWorkspaceId, customWorkspaces } = params;
  const baseVars = resolveRoomDisciplineCssVars(kind, roomKey, scene);
  const activeCustomWs = customWorkspaceId
    ? customWorkspaces.find((w) => w.id === customWorkspaceId)
    : undefined;
  if (activeCustomWs) {
    const identity = inferWorkspaceVisualIdentity(
      { name: activeCustomWs.label, orgName: displayOrgName },
      { iconId: activeCustomWs.iconName, colorId: activeCustomWs.colorId },
    );
    return resolveWorkspaceColorCssVars(identity.colorId, scene, baseVars) as React.CSSProperties;
  }
  if (kind === 'beneficiary' && roomKey in BENEFICIARY_ROOM_COLOR_IDS) {
    return resolveWorkspaceColorCssVars(
      BENEFICIARY_ROOM_COLOR_IDS[roomKey],
      scene,
      baseVars,
    ) as React.CSSProperties;
  }
  return baseVars as React.CSSProperties;
}

export interface StakeholderSurfaceModalsProps {
  kind: WorkspaceStakeholderKind;
  scopeId: string | null;
  targetNonprofitId: string | null;
  testOrgPreviewSampleMode?: boolean;
  emptyByPolicy?: boolean;
  showSetup: boolean;
  orgProfileReady: boolean;
  philRole: PhilStakeholderRole;
  displayOrgName: string;
  activeRoom: StakeholderRoomDefinition;
  bundle: StakeholderRoomLiveBundle;
  visibleCards: readonly ResolvedRoomCard[];
  trayEntries: React.ComponentProps<typeof V8CardTray>['cards'];
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  arranging: boolean;
  openCard: StakeholderCardDefinition | null;
  inspectorTab: SideInspectorTab;
  popupFilter: CardPopupFilter | undefined;
  publishModalOpen: boolean;
  expandedStencil?: boolean;
  latestRecordUpdatedAtIso?: string;
  onNotifySuccess: (message: string) => unknown;
  onConnectIntegrations: () => void;
  onPreviewCsv: () => void;
  onUpdateCardLayout: (cardKey: string, patch: { hidden?: boolean }, message: string) => void;
  onPersistLayouts: (next: CardLayoutInput[], message: string) => Promise<void>;
  onCloseArranging: () => void;
  onAskPhil: (prompt: string, cardKey: string) => void;
  onClosePopup: () => void;
  onSwitchCard: (cardKey: string) => void;
  onHoldApproved: (updated: TeamVolunteerShiftHold) => void;
  onRelaySent: (event: StakeholderRelayEvent) => void;
  onOpenGridPublisher: () => void;
  onClosePublisher: () => void;
  onPublished: (summary: string) => void;
}

export function StakeholderSurfaceModals({
  kind,
  scopeId,
  targetNonprofitId,
  testOrgPreviewSampleMode,
  emptyByPolicy,
  showSetup,
  orgProfileReady,
  philRole,
  displayOrgName,
  activeRoom,
  bundle,
  visibleCards,
  trayEntries,
  surfaceRef,
  arranging,
  openCard,
  inspectorTab,
  popupFilter,
  publishModalOpen,
  expandedStencil = false,
  latestRecordUpdatedAtIso,
  onNotifySuccess,
  onConnectIntegrations,
  onPreviewCsv,
  onUpdateCardLayout,
  onPersistLayouts,
  onCloseArranging,
  onAskPhil,
  onClosePopup,
  onSwitchCard,
  onHoldApproved,
  onRelaySent,
  onOpenGridPublisher,
  onClosePublisher,
  onPublished,
}: StakeholderSurfaceModalsProps) {
  const showBeneficiaryPortal =
    !emptyByPolicy &&
    kind === 'beneficiary' &&
    activeRoom.key === 'home' &&
    (testOrgPreviewSampleMode !== undefined ||
      targetNonprofitId === 'mind-light-test-nonprofit' ||
      Boolean(scopeId?.includes(':preview:')) ||
      scopeId === 'mind-light-test-nonprofit');

  return (
    <>
      {showBeneficiaryPortal ? (
        <BeneficiaryPortalSection
          scopeId={scopeId ?? 'scope-preview'}
          isPreview={testOrgPreviewSampleMode ?? Boolean(scopeId?.includes(':preview:'))}
          onNotify={onNotifySuccess}
        />
      ) : null}
      {showSetup ? (
        <StakeholderDayZeroSetupSection
          orgProfileReady={orgProfileReady}
          programsReady={bundle.bilateralGrants.length > 0 || bundle.customWorkspaces.length > 0}
          hasBilateralGrants={bundle.bilateralGrants.length > 0}
          targetNonprofitId={targetNonprofitId}
          philRole={philRole}
          onConnectIntegrations={onConnectIntegrations}
          onPreviewCsv={onPreviewCsv}
        />
      ) : null}
      {arranging ? (
        <V8CardTray
          page="programs"
          viewer={cardViewerForRole('owner')}
          cards={trayEntries}
          anchor={surfaceRef}
          onAdd={(k) => onUpdateCardLayout(k, { hidden: false }, 'Card restored to room.')}
          onReset={() =>
            void onPersistLayouts(
              activeRoom.cards.map((def, idx) => ({
                cardKey: def.key,
                sizeSpan: def.defaultSpan,
                positionIndex: idx,
                hidden: false,
              })),
              'Room layout reset to default sizes.',
            )
          }
          onDone={onCloseArranging}
          onBuildWithPhil={(p) => onAskPhil(p, 'custom-workspaces')}
          chrome={v8Chrome}
          popupStyles={cardGridStyles}
          ModalComp={Modal}
        />
      ) : null}
      <StakeholderCardWorkbookPopup
        principalKind={kind}
        card={openCard}
        roomIconName={activeRoom.iconName}
        data={openCard ? deriveStakeholderCardData(openCard, bundle) : null}
        orgName={displayOrgName}
        initialTab={inspectorTab}
        initialFilter={popupFilter}
        latestRecordUpdatedAtIso={latestRecordUpdatedAtIso ?? bundle.latestRecordUpdatedAtIso}
        expandedStencil={expandedStencil}
        onClose={onClosePopup}
        onSwitchCard={onSwitchCard}
        onAskPhil={(c) => onAskPhil(`Explain ${c.title} and what needs action next.`, c.key)}
        onHoldApproved={onHoldApproved}
        onRelaySent={onRelaySent}
        onOpenGridPublisher={onOpenGridPublisher}
      />
      <StakeholderPublishGridModal
        isOpen={publishModalOpen}
        kind={kind}
        orgName={displayOrgName}
        room={activeRoom}
        cards={visibleCards}
        onClose={onClosePublisher}
        onPublished={onPublished}
      />
    </>
  );
}
