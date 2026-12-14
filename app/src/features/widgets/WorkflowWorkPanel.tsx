import type { CSSProperties, ReactNode } from 'react';
import { Modal } from '@components/ui/Modal';

export interface WorkflowWorkPanelProps {
  title: string;
  workspaceLabel: string;
  accent: string;
  onClose: () => void;
  children: ReactNode;
}

export function WorkflowWorkPanel({
  title,
  workspaceLabel,
  accent,
  onClose,
  children,
}: WorkflowWorkPanelProps) {
  return (
    <Modal isOpen onClose={onClose} size="wide">
      <div
        data-testid="workspace-workflow-panel"
        style={{ '--workflow-accent': accent } as CSSProperties}
      >
        <Modal.Header title={title} subtitle={workspaceLabel} onClose={onClose} />
        <Modal.Body>{children}</Modal.Body>
      </div>
    </Modal>
  );
}
