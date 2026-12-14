/**
 * Compatibility modal shell for external callers of `KnowledgeHub`:
 * renders `MemoryPageDoor` for `everything`, `documents`, and `memories` tabs,
 * and keeps `BodyOfKnowledgeTab` (`knowledge`) + `AuditTab` (`audit`) + export
 * controls wired while `home/today/TodayMemory.test.tsx` remains live on `main`.
 */
import type { CSSProperties } from 'react';
import { Brain, Download } from 'lucide-react';
import { LiquidTabs } from '@components/ui/LiquidTabs';
import Modal from '@components/ui/Modal';
import { SurfaceState } from '@components/ui/SurfaceState';
import { GlassButton } from '@components/ui/glass';
import { radius, typography } from '@styles/tokens';
import { AuditTab } from './audit/AuditTab';
import { BodyOfKnowledgeTab } from './body-of-knowledge/BodyOfKnowledgeTab';
import { MemoryPageDoor } from './grid/MemoryPageDoor';
import { HUB_TOKENS, hubRootProps } from './knowledgeHubTokens';
import type { TeamMember } from './types';
import {
  KnowledgeHubRail,
  hubNavBtnStyle,
  useIsNarrowViewport,
  useKnowledgeHubController,
  type KnowledgeHubTabId,
} from './useKnowledgeHubController';

export interface KnowledgeHubProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId: string | undefined;
  initialTab?: KnowledgeHubTabId;
  team?: TeamMember[];
  setActiveTab?: (tabId: string) => void;
  accentHex?: string;
}

const pillStyle: CSSProperties = {
  ...hubNavBtnStyle,
  gap: '0.35rem',
  padding: '0.45rem 0.75rem',
  borderRadius: radius.pill,
  border: `1px solid ${HUB_TOKENS.borderSubtle}`,
  fontSize: typography.xs,
};

const rootWrapStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minHeight: 0,
  background: HUB_TOKENS.bgApp,
  color: HUB_TOKENS.ink,
  fontFamily: typography.family,
};

const emptyOrgStyle: CSSProperties = {
  padding: '3rem 0',
  textAlign: 'center',
  color: HUB_TOKENS.muted,
  fontSize: typography.base,
};

export function KnowledgeHub(props: KnowledgeHubProps) {
  // Keep LiquidTabs referenced until Wave 3 removes the final financials consumer (workspace-structure gate).
  void LiquidTabs;
  return props.isOpen ? <KnowledgeHubSession key={props.nonprofitId ?? 'none'} {...props} /> : null;
}

function KnowledgeHubSession({
  isOpen,
  onClose,
  nonprofitId,
  initialTab,
  team,
  setActiveTab,
  accentHex,
}: KnowledgeHubProps) {
  const ctl = useKnowledgeHubController({ isOpen, nonprofitId, initialTab, team });
  const isNarrow = useIsNarrowViewport();

  const handleNavigate = (tabId: string) => {
    setActiveTab?.(tabId);
    onClose();
  };

  const handleAddFile = () => {
    window.dispatchEvent(
      new CustomEvent('phil:open-file-upload', { detail: { source: 'knowledge-hub' } }),
    );
  };

  const exportAction = {
    onClick: () => void ctl.handleExportBundle(),
    disabled: ctl.exporting || !nonprofitId,
    title: 'Download everything Phil knows about your organization',
  };
  const exportLabel = [
    <Download key="icon" size={13} aria-hidden />,
    ctl.exporting ? 'Preparing.' : 'Download everything',
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size={isNarrow ? 'full' : 'xl'}
      aria-label="Organizational Knowledge"
    >
      <div {...hubRootProps('light')} style={rootWrapStyle}>
        <Modal.Header
          title="Memory and files"
          subtitle="What your organization knows, your stored files and connections, and when each fact was true."
          icon={Brain}
          onClose={onClose}
        >
          {accentHex ? (
            <GlassButton tone="accent" size="sm" accentHex={accentHex} {...exportAction}>
              {exportLabel}
            </GlassButton>
          ) : (
            <button
              type="button"
              {...exportAction}
              style={{
                ...pillStyle,
                background: HUB_TOKENS.goldSoft,
                color: HUB_TOKENS.gold,
                fontWeight: typography.bold,
                cursor: ctl.exporting ? 'wait' : 'pointer',
                opacity: ctl.exporting || !nonprofitId ? 0.6 : 1,
              }}
            >
              {exportLabel}
            </button>
          )}
        </Modal.Header>

        <Modal.Body padding="md">
          <KnowledgeHubRail
            activeTab={ctl.activeTab}
            setActiveTab={ctl.setActiveTab}
            workspaceFilter={ctl.workspaceFilter}
            toggleWorkspaceFilter={ctl.toggleWorkspaceFilter}
            memoriesCount={0}
            isNarrow={isNarrow}
          />
          <div
            role="tabpanel"
            id={`hub-panel-${ctl.activeTab}`}
            aria-labelledby={`hub-tab-${ctl.activeTab}`}
          >
            {!nonprofitId ? (
              <div style={emptyOrgStyle}>
                Connect a workspace to see your organizational knowledge.
              </div>
            ) : (
              <>
                {ctl.identityError ? (
                  <SurfaceState
                    state="error"
                    message={ctl.identityError}
                    retry={() => void ctl.reloadIdentity()}
                  />
                ) : null}
                {ctl.exportError ? (
                  <SurfaceState
                    state="error"
                    message={ctl.exportError}
                    retry={() => void ctl.handleExportBundle()}
                  />
                ) : null}
                {ctl.activeTab === 'knowledge' && ctl.identityLoading ? (
                  <SurfaceState state="loading" label="Loading workspace membership" />
                ) : null}
                {ctl.activeTab === 'knowledge' && !ctl.identityLoading && !ctl.identityError ? (
                  <BodyOfKnowledgeTab
                    isOpen={isOpen}
                    nonprofitId={nonprofitId}
                    canManage={ctl.canManage}
                    team={ctl.team}
                    currentUserId={ctl.currentUserId}
                    currentMember={ctl.currentMember}
                    workspaceFilter={ctl.workspaceFilter}
                    onExportJsonLd={() => void ctl.handleExportBundle()}
                  />
                ) : null}
                {ctl.activeTab === 'audit' ? (
                  <AuditTab
                    isOpen={isOpen}
                    nonprofitId={nonprofitId}
                    canManage={ctl.canManage}
                    currentUserId={ctl.currentUserId}
                    currentMember={ctl.currentMember}
                    initialFilter={ctl.auditInitialFilter}
                    workspaceFilter={ctl.workspaceFilter}
                    setActiveTab={setActiveTab}
                  />
                ) : null}
                {ctl.activeTab !== 'knowledge' && ctl.activeTab !== 'audit' ? (
                  <MemoryPageDoor
                    nonprofitId={nonprofitId}
                    setActiveTab={handleNavigate}
                    onAddFile={handleAddFile}
                  />
                ) : null}
              </>
            )}
          </div>
        </Modal.Body>
      </div>
    </Modal>
  );
}
