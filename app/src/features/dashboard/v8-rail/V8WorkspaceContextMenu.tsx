import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, FolderInput, Pencil, Trash2 } from 'lucide-react';
import { ContextMenu, type ContextMenuEntry } from './ContextMenu';
import { Modal } from '@components/ui/Modal';
import {
  WORKSPACE_COLOR_OPTIONS,
  WORKSPACE_ICON_OPTIONS,
  inferWorkspaceVisualIdentity,
} from '@lib/workspaceVisualIdentity';
import type { RailCustomWorkspace, RailGroupTarget } from '../railToolkitLayout';
import v8Styles from './v8Rail.module.css';

// Quick-pick 6x2 icon grid inside the compact right-click popover; full 25-icon catalog is in NewWorkspaceSheet.
const QUICK_MENU_ICON_LIMIT = 12;

export interface RailContextTarget {
  pillId: string;
  label: string;
  isCustom: boolean;
  inMore: boolean;
  x: number;
  y: number;
  triggerEl: HTMLElement | null;
}

export interface V8WorkspaceContextMenuProps {
  target: RailContextTarget | null;
  evening: boolean;
  customWorkspaces: readonly RailCustomWorkspace[];
  onClose: () => void;
  onOpenPill: (pillId: string, label: string, isCustom: boolean) => void;
  onReorder: (pillId: string, direction: 'up' | 'down') => void;
  onMoveGroup: (pillId: string, group: RailGroupTarget) => void;
  onUpdateAppearance: (
    customId: string,
    patch: { iconId?: string; colorId?: string; group?: RailGroupTarget },
  ) => void;
  onRenameCustom: (customId: string, nextLabel: string) => void;
  onDeleteCustom: (customId: string) => void;
}

export function V8WorkspaceContextMenu({
  target,
  evening,
  customWorkspaces,
  onClose,
  onOpenPill,
  onReorder,
  onMoveGroup,
  onUpdateAppearance,
  onRenameCustom,
  onDeleteCustom,
}: V8WorkspaceContextMenuProps) {
  const [renaming, setRenaming] = useState<{ id: string; label: string } | null>(null);
  const [draftName, setDraftName] = useState('');
  const renameInputId = useId();
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (renaming) {
      setDraftName(renaming.label);
      window.setTimeout(() => renameInputRef.current?.focus(), 0);
    }
  }, [renaming]);

  const customWs = target?.isCustom
    ? (customWorkspaces.find((cw) => cw.id === target.pillId) ?? null)
    : null;

  const entries: ContextMenuEntry[] = [];
  if (target) {
    entries.push({
      kind: 'action',
      id: 'open',
      label: `Open ${target.label}`,
      icon: <ExternalLink size={14} />,
      testId: 'rail-ctx-open',
      onSelect: () => onOpenPill(target.pillId, target.label, target.isCustom),
    });

    if (customWs) {
      const identity = inferWorkspaceVisualIdentity(
        { name: customWs.label },
        { iconId: customWs.iconId, colorId: customWs.colorId },
      );
      entries.push(
        { kind: 'separator', id: 'sep-custom-1' },
        {
          kind: 'swatches',
          id: 'colors',
          label: 'Workspace color',
          selectedId: identity.colorId,
          options: WORKSPACE_COLOR_OPTIONS.map((c) => ({
            id: c.id,
            label: c.label,
            hex: evening ? c.eveningHex : c.morningHex,
          })),
          onSelect: (colorId) => onUpdateAppearance(customWs.id, { colorId }),
        },
        {
          kind: 'icons',
          id: 'icons',
          label: 'Workspace icon',
          selectedId: identity.iconId,
          options: WORKSPACE_ICON_OPTIONS.slice(0, QUICK_MENU_ICON_LIMIT).map((opt) => {
            const IconComp = opt.Icon;
            return {
              id: opt.id,
              label: opt.label,
              icon: <IconComp size={14} aria-hidden="true" />,
            };
          }),
          onSelect: (iconId) => onUpdateAppearance(customWs.id, { iconId }),
        },
        { kind: 'separator', id: 'sep-custom-2' },
        {
          kind: 'action',
          id: 'rename',
          label: 'Rename workspace',
          icon: <Pencil size={14} />,
          testId: 'rail-ctx-rename',
          onSelect: () => setRenaming({ id: customWs.id, label: customWs.label }),
        },
      );
    }

    if (target.pillId !== 'home') {
      const nextGroup: RailGroupTarget = target.inMore ? 'primary' : 'more';
      entries.push(
        {
          kind: 'action',
          id: 'move-up',
          label: 'Move up',
          icon: <ArrowUp size={14} />,
          testId: 'rail-ctx-move-up',
          onSelect: () => onReorder(target.pillId, 'up'),
        },
        {
          kind: 'action',
          id: 'move-down',
          label: 'Move down',
          icon: <ArrowDown size={14} />,
          testId: 'rail-ctx-move-down',
          onSelect: () => onReorder(target.pillId, 'down'),
        },
        {
          kind: 'action',
          id: 'move-group',
          label: target.inMore ? 'Pin to Primary rail' : 'Move to More',
          icon: <FolderInput size={14} />,
          testId: 'rail-ctx-move-group',
          onSelect: () =>
            customWs
              ? onUpdateAppearance(customWs.id, { group: nextGroup })
              : onMoveGroup(target.pillId, nextGroup),
        },
      );
    }

    if (customWs) {
      entries.push(
        { kind: 'separator', id: 'sep-delete' },
        {
          kind: 'action',
          id: 'delete',
          label: 'Delete workspace',
          icon: <Trash2 size={14} />,
          danger: true,
          testId: 'rail-ctx-delete',
          onSelect: () => onDeleteCustom(customWs.id),
        },
      );
    }
  }

  const submitRename = () => {
    if (!renaming || !draftName.trim()) return;
    onRenameCustom(renaming.id, draftName.trim());
    setRenaming(null);
  };

  return (
    <>
      <ContextMenu
        open={Boolean(target)}
        x={target?.x ?? 0}
        y={target?.y ?? 0}
        label={target ? `${target.label} workspace actions` : 'Workspace actions'}
        header={target?.label}
        entries={entries}
        returnFocusEl={target?.triggerEl ?? null}
        onClose={onClose}
        testId="rail-context-menu"
      />
      <Modal isOpen={Boolean(renaming)} onClose={() => setRenaming(null)} size="sm">
        <Modal.Header title="Rename workspace" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitRename();
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            padding: '16px 20px 20px',
          }}
        >
          <label htmlFor={renameInputId} style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
            Workspace name
          </label>
          <input
            ref={renameInputRef}
            id={renameInputId}
            type="text"
            value={draftName}
            maxLength={80}
            onChange={(e) => setDraftName(e.target.value)}
            className={v8Styles.nq}
            data-testid="rail-rename-input"
          />
          <div className={v8Styles.nwshFooter}>
            <button type="button" className={v8Styles.btnSm} onClick={() => setRenaming(null)}>
              Cancel
            </button>
            <button
              type="submit"
              className={`${v8Styles.btnSm} ${v8Styles.btnPri}`}
              data-testid="rail-rename-save"
              disabled={!draftName.trim()}
            >
              Save
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
