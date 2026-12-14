import React, { useState } from 'react';
import { Database, Send, Shield, SlidersHorizontal } from 'lucide-react';
import {
  DISCIPLINE_PALETTE_SPECS,
  STAKEHOLDER_CARD_CATALOG,
  STANDARD_PASS_MCC_CATEGORIES,
  clearinghouseApi,
  type BeneficiaryPassAllowance,
  type CatalogIconName,
  type PassMccAuthorizationResult,
  type ResolvedRoomCard,
  type StakeholderCardDefinition,
  type StakeholderRoomDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import {
  PhilConnectorCard,
  PhilWorkspaceSetupCard,
  type PhilStakeholderRole,
  type StakeholderPhilBridgeValue,
} from '@features/phil';
import type { V8TrayCardEntry } from '../grid/V8CardTray';
import { cardSize, defineCard } from '../grid/cardSizes';
import { CATALOG_ICON_MAP, iconForStakeholderCard } from './StakeholderCardFace';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';

const styles = { ...gridStyles, ...inspStyles };

export function dispatchStakeholderEmptyAction(params: {
  actionTarget: string;
  card: StakeholderCardDefinition;
  displayOrgName: string;
  philBridge: StakeholderPhilBridgeValue;
  setActiveTab?: (tab: string) => void;
}): void {
  const { actionTarget, card, displayOrgName, philBridge, setActiveTab } = params;
  if (actionTarget.startsWith('settings:') || actionTarget.startsWith('tab:')) {
    setActiveTab?.(actionTarget.startsWith('tab:') ? actionTarget.slice(4) : actionTarget);
    return;
  }
  if (actionTarget === 'genesis:csv') {
    philBridge.openPhilCsvMapper({
      fileName: 'upload.csv',
      headers: ['Name', 'Amount', 'Date'],
      sampleRows: [],
    });
    return;
  }
  philBridge.askPhilFromStakeholderSurface(
    `Help me set up ${card.title.toLowerCase()} for ${displayOrgName}.`,
    card.key,
  );
}

export function StakeholderRelayBanner(props: {
  message: string | null;
  onDismiss: () => void;
}): React.ReactElement | null {
  if (!props.message) return null;
  return (
    <div
      role="status"
      className={styles.relayBanner}
      data-testid="stakeholder-relay-receipt-banner"
    >
      <span>{props.message}</span>
      <button type="button" className={styles.spanBtn} onClick={props.onDismiss}>
        Dismiss
      </button>
    </div>
  );
}

export function StakeholderSurfaceHeader(props: {
  kind: WorkspaceStakeholderKind;
  activeRoom: StakeholderRoomDefinition;
  rooms: readonly StakeholderRoomDefinition[];
  showRoomNavigation?: boolean;
  showArrange?: boolean;
  arranging: boolean;
  onSelectRoom: (roomKey: string) => void;
  onToggleArrange: () => void;
  onOpenPublishGrid?: () => void;
}): React.ReactElement {
  const RoomIcon = CATALOG_ICON_MAP[props.activeRoom.iconName] ?? CATALOG_ICON_MAP.LayoutDashboard;
  const palette = DISCIPLINE_PALETTE_SPECS[props.kind];
  const showRooms = props.showRoomNavigation !== false;
  const showArrange = props.showArrange !== false;
  return (
    <header className={styles.topBar}>
      <div className={styles.titleCluster}>
        <span className={styles.roomIconBadge} aria-hidden="true">
          <RoomIcon size={16} />
        </span>
        <h1 className={styles.roomHeading}>{props.activeRoom.label}</h1>
        <span className={styles.roleTag} data-testid="stakeholder-discipline-tag">
          <span
            className={styles.disciplineDot}
            style={{ background: palette.specHex }}
            aria-hidden="true"
          />
          {STAKEHOLDER_CARD_CATALOG[props.kind].label}
        </span>
      </div>
      <div className={styles.toolbar}>
        {showRooms ? (
          <div className={styles.roomPills} role="tablist" aria-label="Stakeholder rooms">
            {props.rooms.map((rm) => (
              <button
                key={rm.key}
                type="button"
                role="tab"
                aria-selected={rm.key === props.activeRoom.key}
                className={styles.roomPill}
                onClick={() => props.onSelectRoom(rm.key)}
              >
                {rm.label}
              </button>
            ))}
          </div>
        ) : null}
        {props.onOpenPublishGrid ? (
          <button
            type="button"
            className={styles.arrangeBtn}
            data-testid="stakeholder-publish-grid-btn"
            onClick={props.onOpenPublishGrid}
          >
            <Send size={13} aria-hidden="true" />
            <span>Send / Post Grid</span>
          </button>
        ) : null}
        {showArrange ? (
          <button
            type="button"
            className={styles.arrangeBtn}
            aria-pressed={props.arranging}
            data-testid="stakeholder-arrange-toggle"
            onClick={props.onToggleArrange}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>{props.arranging ? 'Done Reshaping' : 'Reshape / Arrange'}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function buildStakeholderTrayEntries(
  hiddenCards: readonly ResolvedRoomCard[],
  roomIconName: CatalogIconName,
): V8TrayCardEntry[] {
  return hiddenCards.map((item) => ({
    key: item.definition.key,
    module: {
      card: defineCard({
        key: item.definition.key.toLowerCase().replace(/[^a-z0-9.-]/g, '-'),
        title: item.definition.title,
        page: 'programs',
        group: 'programs',
        hasSummaryFace: true,
        size: { min: cardSize(1, 1), max: cardSize(4, 2), defaultSize: cardSize(1, 1) },
      }),
      icon: iconForStakeholderCard(item.definition.key, roomIconName),
      popup: { size: 'lg', sentence: item.definition.source },
      useCardState: () => ({ status: 'ready' }),
      stencil: {
        kind: 'figure',
        useModel: () => ({
          value: { display: item.definition.title },
          line: item.definition.source,
        }),
      },
      expanded: {
        kind: 'dossier-split',
        shape: 'compact',
        useModel: () => ({
          listTitle: item.definition.title,
          items: [],
          selectedId: null,
          detail: null,
          zeroLine: item.definition.source,
        }),
      },
    },
  }));
}

export function StakeholderDayZeroSetupSection(props: {
  orgProfileReady: boolean;
  programsReady: boolean;
  hasBilateralGrants: boolean;
  targetNonprofitId: string | null;
  philRole: PhilStakeholderRole;
  onConnectIntegrations: () => void;
  onPreviewCsv: () => void;
}): React.ReactElement {
  return (
    <section className={styles.setupSection} aria-label="Day-zero workspace setup">
      <PhilWorkspaceSetupCard
        orgProfileReady={props.orgProfileReady}
        programsReady={props.programsReady}
        tools={[
          {
            slug: 'quickbooks',
            name: 'QuickBooks Online',
            access: props.hasBilateralGrants ? 'shared_via_org' : 'needs_connect',
          },
          { slug: 'givebutter', name: 'Givebutter CRM', access: 'needs_connect' },
        ]}
        onConnect={props.onConnectIntegrations}
        onPreviewCsv={props.onPreviewCsv}
      />
      <PhilConnectorCard
        providerKey="quickbooks"
        providerName="QuickBooks & Slack Feed"
        nonprofitId={props.targetNonprofitId}
        role={props.philRole}
        compact
        onOAuthConnect={props.onConnectIntegrations}
      />
    </section>
  );
}

export function StakeholderPassSimulatorBox(props: {
  activePassAllowance: BeneficiaryPassAllowance | null;
}): React.ReactElement {
  const [mccCategory, setMccCategory] = useState<string>('grocery');
  const [mccOutcome, setMccOutcome] = useState<PassMccAuthorizationResult | null>(null);

  const handleCheck = () => {
    const allowance = props.activePassAllowance ?? {
      pass_status: 'active' as const,
      allowed_mcc_categories: ['grocery', 'transit', 'utility'],
      remaining_cents: 15000,
      expires_at: null,
      zero_pii_attestation: true,
    };
    setMccOutcome(
      clearinghouseApi.evaluatePassMccAuthorization(allowance, {
        mccCategory,
        requestedCents: 2500,
      }),
    );
  };

  return (
    <div className={styles.lineagePanel} data-testid="pass-mcc-simulator">
      <h4 className={styles.lineageTitle}>Zero-PII MCC Guardrail Check ($25.00 sample)</h4>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <CustomSelect
          aria-label="MCC category"
          value={mccCategory}
          onChange={(e) => setMccCategory(e.target.value)}
          options={STANDARD_PASS_MCC_CATEGORIES.map((cat) => ({
            value: cat,
            label: cat.charAt(0).toUpperCase() + cat.slice(1),
          }))}
        />
        <button type="button" className={styles.secondaryActionBtn} onClick={handleCheck}>
          Verify category
        </button>
        {mccOutcome ? (
          <span data-testid="pass-mcc-verdict" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
            {mccOutcome.allowed
              ? `Authorized (${mccOutcome.normalized_mcc_category})`
              : `Blocked: ${mccOutcome.reason_code}`}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function StakeholderBackendLineagePanel(props: {
  card: StakeholderCardDefinition;
}): React.ReactElement {
  const { lineage } = props.card;
  return (
    <section
      className={styles.lineagePanel}
      aria-label="Backend and RLS lineage"
      data-testid="stakeholder-card-lineage"
    >
      <h4 className={styles.lineageTitle}>
        <Database size={13} style={{ display: 'inline', marginRight: 6 }} aria-hidden="true" />
        Backend and RLS Lineage
      </h4>
      <div className={styles.lineageGrid}>
        <div className={styles.lineageCell}>
          <span className={styles.lineageKey}>API Barrel</span>
          <code className={styles.lineageValue}>{lineage.apiBarrel}</code>
        </div>
        <div className={styles.lineageCell}>
          <span className={styles.lineageKey}>Edge Function</span>
          <code className={styles.lineageValue}>
            {lineage.edgeFunction ?? 'PostgREST direct (RLS enforced)'}
          </code>
        </div>
        <div className={styles.lineageCell}>
          <span className={styles.lineageKey}>Postgres Tables</span>
          <code className={styles.lineageValue}>{lineage.tables.join(', ')}</code>
        </div>
        <div className={styles.lineageCell}>
          <span className={styles.lineageKey}>RLS Rule</span>
          <span className={styles.lineageValue}>
            <Shield size={12} style={{ display: 'inline', marginRight: 4 }} aria-hidden="true" />
            {lineage.rlsRule}
          </span>
        </div>
      </div>
    </section>
  );
}
