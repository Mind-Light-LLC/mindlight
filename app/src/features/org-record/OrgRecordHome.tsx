import { useEffect, useMemo, useState } from 'react';
import { Link2 } from 'lucide-react';
import { KnowledgeHub } from '@features/knowledge-hub';
import { PhilIslandDock } from '@features/phil';
import { useMlScene } from '@hooks/useMlScene';
import { deriveOrgRecord } from './orgRecordModel';
import { composePhilFirstTurn } from './composePhilFirstTurn';
import { markOrgRecordSeen } from './orgRecordSeen';
import { useOrgRecordSources } from './useOrgRecordSources';
import { DayOneWhatPhilFoundColumns } from './DayOneWhatPhilFoundColumns';
import { readConnectedToolsFromStorage, resolveDayOneViewModel } from './dayOneHomeData';
import styles from './orgRecord.module.css';
import type {
  OrgRecordBundle,
  OrgRecordGrantMatchItem,
  OrgRecordIdentityInput,
  OrgRecordProgramItem,
} from './types';

export interface OrgRecordHomeProps {
  nonprofit: {
    id: string;
    name?: string | null;
    mission_statement?: string | null;
    mission?: string | null;
    description?: string | null;
    ein?: string | null;
    city?: string | null;
    state?: string | null;
    website?: string | null;
    principal_officer?: string | null;
    ntee_code?: string | null;
    irs_subsection?: string | null;
    country?: string | null;
    tax_form_990_url?: string | null;
    compliance_990_url?: string | null;
    program_expense_percent?: number | null;
  };
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  programCount?: number;
  grantCount?: number;
  /** First confirmed program name, for Phil's grant-fit ask. Null when none. */
  namedProgram?: string | null;
  setActiveTab?: (tabId: string) => void;
  onNavigate?: (tabId: string) => void;
  onConnectTools?: () => void;
  connectedTools?: ReadonlyArray<string>;
  bundle?: OrgRecordBundle;
  programs?: OrgRecordProgramItem[];
  grants?: OrgRecordGrantMatchItem[];
}

function identityFromNonprofit(nonprofit: OrgRecordHomeProps['nonprofit']): OrgRecordIdentityInput {
  return {
    name: nonprofit.name,
    mission: nonprofit.mission_statement || nonprofit.mission || nonprofit.description,
    ein: nonprofit.ein,
    nteeCode: nonprofit.ntee_code,
    irsSubsection: nonprofit.irs_subsection,
    countryCode: nonprofit.country,
    taxForm990Url: nonprofit.tax_form_990_url,
    compliance990Url: nonprofit.compliance_990_url,
    programExpensePercent: nonprofit.program_expense_percent,
  };
}

/**
 * Day-one Home (Chapter 2): YOUR WORKSPACE header, PHIL'S READ summary banner,
 * and the 3-column WHAT PHIL FOUND grid with provenance chips and live tool callouts.
 */
export function OrgRecordHome({
  nonprofit,
  user,
  programCount = 0,
  grantCount = 0,
  namedProgram = null,
  setActiveTab,
  onNavigate,
  onConnectTools,
  connectedTools: connectedToolsProp,
  bundle,
  programs: programsProp,
  grants: grantsProp,
}: OrgRecordHomeProps) {
  const scene = useMlScene();
  const sources = useOrgRecordSources(nonprofit.id);
  const [philOpen, setPhilOpen] = useState(false);
  const [hubInitialTab, setHubInitialTab] = useState<'documents' | undefined>(undefined);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(false);
  const [addedPrograms, setAddedPrograms] = useState<OrgRecordProgramItem[]>([]);
  const [storageTools, setStorageTools] = useState<string[]>(() => readConnectedToolsFromStorage());

  useEffect(() => {
    markOrgRecordSeen(nonprofit.id);
  }, [nonprofit.id]);

  useEffect(() => {
    const syncTools = (event?: Event): void => {
      const custom = event as
        CustomEvent<{ connectedTools?: string[]; tools?: string[] }> | undefined;
      const fromDetail = custom?.detail?.connectedTools ?? custom?.detail?.tools;
      if (Array.isArray(fromDetail)) {
        setStorageTools(fromDetail.map((t) => String(t).trim().toLowerCase()).filter(Boolean));
        return;
      }
      setStorageTools(readConnectedToolsFromStorage());
    };
    window.addEventListener('ml-connected-tools-updated', syncTools as EventListener);
    window.addEventListener('storage', syncTools);
    return () => {
      window.removeEventListener('ml-connected-tools-updated', syncTools as EventListener);
      window.removeEventListener('storage', syncTools);
    };
  }, []);

  const mergedConnectedTools = useMemo(() => {
    const set = new Set<string>(storageTools);
    for (const tool of connectedToolsProp ?? []) {
      set.add(tool.trim().toLowerCase());
    }
    return [...set];
  }, [connectedToolsProp, storageTools]);

  const vm = useMemo(() => {
    const base = resolveDayOneViewModel({
      nonprofit,
      bundle,
      programs: programsProp,
      grants: grantsProp,
      namedProgram,
    });
    if (addedPrograms.length === 0) return base;
    return {
      ...base,
      programs: [...base.programs, ...addedPrograms],
    };
  }, [addedPrograms, bundle, grantsProp, namedProgram, nonprofit, programsProp]);

  const objects = deriveOrgRecord({
    identity: identityFromNonprofit(nonprofit),
    programCount: programCount || vm.programs.length,
    grantCount: grantCount || vm.grants.length,
    moneyConnected: sources.moneyConnected || mergedConnectedTools.includes('quickbooks'),
    ownedFileCount: sources.ownedFileCount,
    queried: true,
  });

  const firstTurnRecord = composePhilFirstTurn({
    orgName: nonprofit.name || vm.orgName,
    objects,
    namedProgram: namedProgram ?? vm.programs[0]?.title ?? null,
  });

  const navigateTo = (tabId: string): void => {
    onNavigate?.(tabId);
    setActiveTab?.(tabId);
  };

  const handleConnectToolsClick = (): void => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('ml-open-connect-tools-modal', {
          detail: { source: 'home-header' },
        }),
      );
      window.dispatchEvent(
        new CustomEvent('phil:launch-integration', {
          detail: { source: 'home-header' },
        }),
      );
    }
    onConnectTools?.();
  };

  const handleStartWritingGrant = (grant: OrgRecordGrantMatchItem): void => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('ml-start-grant-draft', {
          detail: {
            grantTitle: grant.grantTitle,
            funderName: grant.funderName,
            amount: grant.amount,
            dueDate: grant.dueDate,
            fitProgram: grant.fitProgram,
          },
        }),
      );
    }
    navigateTo('grants');
  };

  const handleOpenKnowledgeFiles = (): void => {
    setHubInitialTab('documents');
    setMemoryOpen(true);
  };

  const allFourConnected = mergedConnectedTools.length >= 4;
  const quickbooksConnected = mergedConnectedTools.includes('quickbooks');
  const submittableConnected = mergedConnectedTools.includes('submittable');

  return (
    <div className={styles.root} data-or-scene={scene} data-testid="org-record-home">
      <div className={styles.column}>
        {/* 1. Top Workspace Header */}
        <header className={styles.headerRow}>
          <div className={styles.headerCopy} data-testid="org-record-identity">
            <p className={styles.eyebrow}>YOUR WORKSPACE</p>
            <h1 className={styles.greeting}>{vm.orgName}</h1>
            <p className={styles.subtitleLine}>{vm.subtitleLine}</p>
          </div>
          <button
            type="button"
            className={styles.connectBtn}
            onClick={handleConnectToolsClick}
            data-testid="connect-your-tools-btn"
          >
            <Link2 size={15} aria-hidden="true" />
            <span>
              {allFourConnected
                ? `Connect your tools · Connected (${mergedConnectedTools.length})`
                : 'Connect your tools'}
            </span>
          </button>
        </header>

        {/* 2. PHIL'S READ Summary Banner Card */}
        <section
          className={styles.philsReadCard}
          aria-label="Phil's read"
          data-testid="phils-read-banner"
        >
          <p className={styles.philsReadBadge}>✨ PHIL&apos;S READ</p>
          <p className={styles.philsReadHeadline}>{vm.philsReadHeadline}</p>
          <p className={styles.philsReadSubtext}>{vm.philsReadSubtext}</p>
        </section>

        {/* 3. WHAT PHIL FOUND Section Header */}
        <div className={styles.sectionHeader}>
          <p className={styles.sectionLabel}>WHAT PHIL FOUND</p>
          <p className={styles.sectionMeta}>2 public sources · read today</p>
        </div>

        {/* 4. 3-Column WHAT PHIL FOUND Grid */}
        <section aria-label="What Phil found">
          <DayOneWhatPhilFoundColumns
            ein={vm.ein}
            websiteDomain={vm.websiteDomain}
            programs={vm.programs}
            financials={vm.financials}
            grants={vm.grants}
            quickbooksConnected={quickbooksConnected}
            submittableConnected={submittableConnected}
            editingRecord={editingRecord}
            onAddProgram={(prog) => setAddedPrograms((prev) => [...prev, prog])}
            onStartWritingGrant={handleStartWritingGrant}
          />
        </section>

        {/* 5. Secondary Record & Knowledge Controls */}
        <div className={styles.footerActionsRow}>
          <button
            type="button"
            className={styles.inlineActionBtn}
            onClick={handleOpenKnowledgeFiles}
            data-testid="org-record-knowledge"
          >
            Upload files or bylaws
          </button>
          <button
            type="button"
            className={styles.inlineActionBtn}
            onClick={() => setEditingRecord((prev) => !prev)}
            data-testid="edit-record-toggle"
          >
            {editingRecord ? 'Done editing' : 'Edit record'}
          </button>
        </div>
      </div>

      <PhilIslandDock
        nonprofit={nonprofit}
        user={user}
        tabId="home"
        scene={scene}
        attentionCount={0}
        open={philOpen}
        onOpenChange={setPhilOpen}
        firstTurnRecord={firstTurnRecord}
      />
      <KnowledgeHub
        isOpen={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        nonprofitId={nonprofit.id}
        initialTab={hubInitialTab}
        setActiveTab={(tab) => navigateTo(tab)}
      />
    </div>
  );
}
