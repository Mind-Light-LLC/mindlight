import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  FileText,
  FolderOpen,
  type LucideIcon,
} from 'lucide-react';
import { brand, ink, line, semantic, surface } from '@styles/palette';
import type {
  PhilBrowserDeliverableAction,
  PhilBrowserDeliverableKind,
} from './philInlineBrowserTypes';

const DELIVERABLE_ICON: Record<PhilBrowserDeliverableKind, LucideIcon> = {
  save_to_grants: BookmarkPlus,
  open_loi_draft: FileText,
  open_document: FolderOpen,
  open_workspace: ArrowUpRight,
  custom: ArrowUpRight,
};

export interface PhilDeliverableActionPillsProps {
  actions: readonly PhilBrowserDeliverableAction[];
  onTrigger?: (action: PhilBrowserDeliverableAction) => void | Promise<void>;
}

/**
 * 1-click deliverable action pills rendered directly under a Phil follow-up bubble
 * (e.g. `Save to Grants`, `Open LOI draft`) using Mind Light V8 palette tokens.
 */
export const PhilDeliverableActionPills = ({
  actions,
  onTrigger,
}: PhilDeliverableActionPillsProps) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<Record<string, boolean>>({});
  const [failedId, setFailedId] = useState<string | null>(null);

  if (!Array.isArray(actions) || actions.length === 0) {
    return null;
  }

  const handleClick = async (action: PhilBrowserDeliverableAction) => {
    if (busyId || completedIds[action.id]) return;
    setFailedId(null);
    if (!onTrigger) {
      if (action.href && typeof window !== 'undefined') {
        window.open(action.href, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    setBusyId(action.id);
    try {
      await onTrigger(action);
      setCompletedIds((prev) => ({ ...prev, [action.id]: true }));
    } catch {
      setFailedId(action.id);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="group"
      aria-label="Deliverable actions"
      data-testid="phil-browser-deliverable-pills"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '0.5rem',
        marginTop: '0.65rem',
      }}
    >
      {actions.map((action, index) => {
        const isPrimary = index === 0;
        const isBusy = busyId === action.id;
        const isCompleted = Boolean(completedIds[action.id]);
        const isFailed = failedId === action.id;
        const Icon = isCompleted ? Check : DELIVERABLE_ICON[action.kind];
        const label = isCompleted
          ? (action.completedLabel ?? 'Done')
          : isFailed
            ? 'Try again'
            : action.label;

        return (
          <button
            key={action.id}
            type="button"
            disabled={isBusy}
            data-testid={`phil-deliverable-pill-${action.id}`}
            onClick={() => void handleClick(action)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.42rem 0.85rem',
              borderRadius: '999px',
              border: isCompleted
                ? `1px solid ${semantic.successDeep}`
                : isPrimary
                  ? `1px solid ${brand.goldDeep}`
                  : `1px solid ${line.strong}`,
              background: isCompleted ? surface.sunk : isPrimary ? brand.goldWash : surface.raised,
              color: isCompleted ? semantic.successDeep : isFailed ? semantic.dangerDeep : ink[900],
              fontSize: '0.82rem',
              fontWeight: 500,
              lineHeight: 1.2,
              cursor: isBusy ? 'wait' : 'pointer',
              opacity: isBusy ? 0.72 : 1,
              transition: 'background 140ms ease, border-color 140ms ease',
            }}
          >
            <Icon size={14} strokeWidth={2} aria-hidden />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
};
