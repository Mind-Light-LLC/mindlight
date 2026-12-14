import React from 'react';
import { Globe } from 'lucide-react';
import { StatusPill } from '@components/ui/StatusPill';
import { WorkspaceMark } from '@components/ui/WorkspaceMark';
import { SettingsCtaButton } from '../components/settingsUi/SettingsCtaButton';
import { STATUS_PILL_TONE, getStatusLabel } from './reviewStatusModel';
import { describeRowActionLabel, describeWorkspaceRow } from './storeSharingCopy';
import type { SharedWorkspaceSummary } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface SharedWorkspaceListProps {
  workspaces: readonly SharedWorkspaceSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  panelId: string;
  disabled?: boolean;
}

export const SharedWorkspaceList: React.FC<SharedWorkspaceListProps> = ({
  workspaces,
  selectedId,
  onSelect,
  panelId,
  disabled = false,
}) => (
  <ul className={styles.workspaceList}>
    {workspaces.map((workspace) => {
      const selected = workspace.id === selectedId;
      const action = describeRowActionLabel(workspace, selected);
      const pillTone = STATUS_PILL_TONE[workspace.status];
      const statusLabel = getStatusLabel(workspace.status);

      return (
        <li
          key={workspace.id}
          className={
            selected ? `${styles.workspaceRow} ${styles.workspaceRowSelected}` : styles.workspaceRow
          }
        >
          <WorkspaceMark iconId={workspace.iconId} colorId={workspace.colorId} size={28} />

          <div className={styles.workspaceBody}>
            <div className={styles.workspaceTitleLine}>
              <span className={styles.workspaceName}>{workspace.name}</span>
              <StatusPill
                tone={pillTone}
                size="md"
                icon={workspace.status === 'listed' ? Globe : undefined}
              >
                {statusLabel}
              </StatusPill>
            </div>
            <p className={styles.workspaceMeta}>{describeWorkspaceRow(workspace)}</p>
          </div>

          <div className={styles.workspaceActions}>
            <SettingsCtaButton
              variant={selected ? 'primary' : 'secondary'}
              size="compact"
              disabled={disabled}
              aria-label={action.ariaLabel}
              aria-expanded={selected}
              aria-controls={panelId}
              className={styles.focusable}
              style={{ padding: '6px 12px', fontSize: '12.5px' }}
              onClick={() => onSelect(workspace.id)}
            >
              {action.visible}
            </SettingsCtaButton>
          </div>
        </li>
      );
    })}
  </ul>
);
