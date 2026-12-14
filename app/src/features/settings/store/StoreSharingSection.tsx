import React, { useCallback, useId, useState } from 'react';
import { Store } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { SettingsGroup } from '../shell/SettingsGroup';
import { SettingsPanelHeader } from '../shell/SettingsPanelHeader';
import { PublishReviewPanel } from './PublishReviewPanel';
import { SharedWorkspaceList } from './SharedWorkspaceList';
import { ShareWorkspaceMenu } from './ShareWorkspaceMenu';
import { StoreSwitchRows } from './StoreSwitchRows';
import {
  STORE_SHARING_COPY,
  describeGroupDescription,
  describeGroupTitle,
} from './storeSharingCopy';
import type { StoreSharingPort } from './storeSharingTypes';
import { useStoreSharing } from './useStoreSharing';
import styles from './storeSharing.module.css';

const ALLOWED_BASE_TABS = new Set(['financials', 'donors', 'programs', 'grants']);

function parseBaseTabFromRailId(railId: string): string | null {
  const parts = railId.split(':');
  if (parts.length < 3 || parts[0] !== 'custom') return null;
  const base = parts[1];
  return ALLOWED_BASE_TABS.has(base) ? base : null;
}

export interface StoreSharingSectionProps {
  nonprofitId: string;
  orgName: string;
  canManage: boolean;
  port?: StoreSharingPort;
  initialSelectedId?: string | null;
}

export const StoreSharingSection: React.FC<StoreSharingSectionProps> = ({
  nonprofitId,
  orgName,
  canManage,
  port,
  initialSelectedId = null,
}) => {
  const { setDashboardTab } = useWorkspace() as {
    setDashboardTab?: (tab: string) => void;
  };
  const panelId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);

  const {
    status,
    snapshot,
    pendingSettings,
    busyAction,
    reload,
    setSetting,
    startDraft,
    submitForReview,
    withdraw,
  } = useStoreSharing(nonprofitId, port);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedId((prev) => (prev === id ? null : id));
  }, []);

  const handleStartDraft = useCallback(
    async (workspaceId: string) => {
      const createdId = await startDraft(workspaceId);
      if (createdId) {
        setSelectedId(createdId);
      }
    },
    [startDraft],
  );

  const handleOpenWorkspace = useCallback(
    (railId: string) => {
      const baseTab = parseBaseTabFromRailId(railId);
      if (baseTab) {
        setDashboardTab?.(baseTab);
      }
    },
    [setDashboardTab],
  );

  const resolvedOrgName = snapshot?.orgName || orgName;
  const neverList = snapshot?.settings.neverListPublicly ?? false;
  const shareDisabled = !canManage || neverList || busyAction;
  const shareDisabledReason = neverList ? STORE_SHARING_COPY.privateModeBlockedReason : null;

  const selectedWorkspace =
    snapshot && selectedId ? (snapshot.workspaces.find((w) => w.id === selectedId) ?? null) : null;
  const selectedReview =
    snapshot && selectedWorkspace ? (snapshot.reviews[selectedWorkspace.id] ?? null) : null;

  return (
    <div className={styles.scope}>
      <SettingsPanelHeader
        title={STORE_SHARING_COPY.panelTitle}
        description={STORE_SHARING_COPY.panelDescription}
      />

      {status === 'loading' ? (
        <SurfaceState
          state="loading"
          shape="rows"
          lines={4}
          label={STORE_SHARING_COPY.loadingLabel}
        />
      ) : status === 'not-connected' ? (
        <SurfaceState
          state="not-connected"
          source={STORE_SHARING_COPY.notConnectedSource}
          connect={null}
        />
      ) : status === 'error' || !snapshot ? (
        <SurfaceState
          state="error"
          title={STORE_SHARING_COPY.loadErrorTitle}
          message={STORE_SHARING_COPY.loadErrorMessage}
          retry={reload}
          retryLabel={STORE_SHARING_COPY.loadErrorRetry}
        />
      ) : (
        <>
          <StoreSwitchRows
            settings={snapshot.settings}
            pending={pendingSettings}
            canManage={canManage}
            onChange={(key, next) => {
              void setSetting(key, next);
            }}
          />

          <SettingsGroup
            title={describeGroupTitle(resolvedOrgName)}
            description={
              snapshot.workspaces.length > 0
                ? describeGroupDescription(snapshot.workspaces.length)
                : undefined
            }
            actions={
              <ShareWorkspaceMenu
                options={snapshot.shareable}
                disabled={shareDisabled}
                disabledReason={shareDisabledReason}
                onPick={(id) => {
                  void handleStartDraft(id);
                }}
              />
            }
          >
            {snapshot.workspaces.length === 0 ? (
              <SurfaceState
                state="empty"
                icon={Store}
                title={STORE_SHARING_COPY.emptyTitle}
                description={STORE_SHARING_COPY.emptyDescription}
                action={
                  !shareDisabled && snapshot.shareable.length > 0
                    ? {
                        label: STORE_SHARING_COPY.shareButton,
                        onClick: () => {
                          const first = snapshot.shareable[0];
                          if (first) void handleStartDraft(first.id);
                        },
                      }
                    : undefined
                }
              />
            ) : (
              <SharedWorkspaceList
                workspaces={snapshot.workspaces}
                selectedId={selectedWorkspace?.id ?? null}
                onSelect={handleToggleSelect}
                panelId={panelId}
                disabled={busyAction}
              />
            )}
          </SettingsGroup>

          {selectedWorkspace && selectedReview ? (
            <PublishReviewPanel
              id={panelId}
              workspace={selectedWorkspace}
              review={selectedReview}
              neverListPublicly={neverList}
              canManage={canManage}
              busy={busyAction}
              onSubmit={(assertions) => {
                void submitForReview(selectedWorkspace.id, assertions);
              }}
              onWithdraw={() => {
                void withdraw(selectedWorkspace.id);
              }}
              onOpenWorkspace={handleOpenWorkspace}
            />
          ) : null}
        </>
      )}
    </div>
  );
};

export default StoreSharingSection;
