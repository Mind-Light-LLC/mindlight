// dialog-contract: exempt -- non-modal rail popover matching NewWorkspaceSheet
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useMlScene } from '@hooks/useMlScene';
import {
  customWorkspaceRailVars,
  inferWorkspaceVisualIdentity,
} from '@lib/workspaceVisualIdentity';
import type { NewWorkspaceSheetProps } from '../NewWorkspaceSheet';
import v8Styles from '../v8Rail.module.css';
import { DescribePane, type DescribePaneSeed } from './DescribePane';
import { GenesisStoreCsvStrip } from './GenesisStoreCsvStrip';
import { GenesisTabs } from './GenesisTabs';
import type { GenesisMode, GenesisSheetConfig } from './genesisTypes';
import {
  MADE_BY_MIND_LIGHT_PACKS,
  StartFromOnePane,
  useSharedPacks,
  type RecordSetKey,
} from './store';
import styles from './genesis.module.css';

const DEFAULT_AVAILABLE_RECORD_SETS: readonly RecordSetKey[] = ['people', 'programs'];

export interface GenesisSheetProps extends Omit<NewWorkspaceSheetProps, 'genesis'> {
  genesis: GenesisSheetConfig;
  describeSlot?: ReactNode;
  storeSlot?: ReactNode;
}

const DESCRIBE_COPY =
  'Tell Phil what you want to keep track of. You can change everything before you create it.';
const STORE_COPY =
  'Start from a workspace Mind Light or another nonprofit built. You get its cards and lists, never their data.';

export function GenesisSheet({
  onClose,
  orgName,
  orgMission,
  orgCategory,
  genesis,
  describeSlot,
  storeSlot,
}: GenesisSheetProps) {
  const rawTitleId = useId();
  const titleId = `genesis-sheet-title-${rawTitleId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [mode, setMode] = useState<GenesisMode>('describe');
  const [packSeed, setPackSeed] = useState<DescribePaneSeed | null>(null);
  const evening = useMlScene() === 'evening';
  const sharedPacks = useSharedPacks();
  const sectionRef = useRef<HTMLElement>(null);

  const defaultResolved = inferWorkspaceVisualIdentity({
    name: 'Case Management',
    orgName,
    orgMission,
    orgCategory,
  });
  const [paneVars, setPaneVars] = useState<CSSProperties | null>(null);
  const previewVars = paneVars ?? customWorkspaceRailVars(defaultResolved.colorId, evening);

  const activeMode: GenesisMode = genesis.storeEnabled ? mode : 'describe';
  const sizeClass = activeMode === 'store' ? v8Styles.nwshXL : v8Styles.nwshWide;

  return (
    <section
      ref={sectionRef}
      role="dialog"
      aria-labelledby={titleId}
      className={`${v8Styles.nwsh} ${sizeClass}`}
      style={previewVars}
      data-cw="home"
      data-genesis-mode={activeMode}
      data-testid="grid-new-sheet"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <header className={styles.header}>
        <h2 id={titleId} className={styles.headerTitle}>
          New workspace
        </h2>
        <GenesisTabs value={activeMode} onChange={setMode} storeEnabled={genesis.storeEnabled} />
        <span className={styles.headerSpacer} aria-hidden="true" />
        <button
          type="button"
          className={v8Styles.nwshClose}
          aria-label="Close"
          data-testid="grid-new-close"
          onClick={onClose}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </header>
      <p className={v8Styles.nwshDesc}>{activeMode === 'store' ? STORE_COPY : DESCRIBE_COPY}</p>
      {activeMode === 'describe' ? (
        <div
          id="genesis-panel-describe"
          role="tabpanel"
          aria-labelledby={genesis.storeEnabled ? 'genesis-tab-describe' : undefined}
          className={styles.body}
        >
          {describeSlot ?? (
            <DescribePane
              onClose={onClose}
              onCreateGenesis={genesis.onCreateGenesis}
              orgName={orgName}
              orgMission={orgMission}
              orgCategory={orgCategory}
              initialSeed={packSeed}
              onPreviewVarsChange={setPaneVars}
            />
          )}
        </div>
      ) : (
        <div
          id="genesis-panel-store"
          role="tabpanel"
          aria-labelledby="genesis-tab-store"
          className={styles.body}
        >
          {storeSlot ?? (
            <>
              <GenesisStoreCsvStrip
                orgName={orgName}
                orgMission={orgMission}
                orgCategory={orgCategory}
                onCreateGenesis={genesis.onCreateGenesis}
              />
              <StartFromOnePane
                mindLight={MADE_BY_MIND_LIGHT_PACKS}
                shared={sharedPacks}
                availableRecordSets={DEFAULT_AVAILABLE_RECORD_SETS}
                restriction={null}
                onUse={(pack) => {
                  setPackSeed({
                    name: pack.name,
                    iconId: pack.iconId,
                    colorId: pack.colorId,
                  });
                  setMode('describe');
                }}
              />
            </>
          )}
        </div>
      )}
    </section>
  );
}
