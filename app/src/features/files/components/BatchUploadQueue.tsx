import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { DISCIPLINE_FOLDERS, DISCIPLINE_LABEL } from '@lib/disciplines';
import { formatFileSize } from '@lib/uploadGuard';
import { typography } from '@styles/tokens';
import { UNFILED_LABEL } from '../finder/finderModel';
import type { UploadItemStatus, UploadTarget } from '../hooks/useWorkspaceFilesUpload';
import type { UploadClassification } from '../upload/classifyUpload';
import { UploadDestinationFields } from './UploadDestinationFields';

export interface StagedUploadItem {
  id: string;
  file: File;
  classification: UploadClassification;
  target: UploadTarget;
  overridden: boolean;
  status: UploadItemStatus;
  errorMessage: string | null;
}

const INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.10))';
const BORDER_STRONG = 'var(--ml-color-border-strong, rgba(26, 26, 23, 0.16))';
const BG_MUTED = 'var(--ml-color-bg-muted, rgba(26, 26, 23, 0.04))';
const GOLD = 'var(--ml-color-accent-gold, #8b6c2f)';
const GOLD_SOFT = 'var(--ml-color-accent-gold-soft, rgba(212, 175, 55, 0.12))';
const SUCCESS_INK = 'var(--ml-color-success-ink, #166534)';
const DANGER_INK = 'var(--ml-color-danger-ink, #b91c1c)';

function folderLabelFor(target: UploadTarget): string | null {
  if (!target.discipline || !target.folder) return null;
  return DISCIPLINE_FOLDERS[target.discipline].find((f) => f.id === target.folder)?.label ?? null;
}

export function uploadDestinationLabel(target: UploadTarget): string {
  if (!target.discipline) return UNFILED_LABEL;
  const folder = folderLabelFor(target);
  return folder
    ? `${DISCIPLINE_LABEL[target.discipline]} / ${folder}`
    : DISCIPLINE_LABEL[target.discipline];
}

const STATUS_LABEL: Record<UploadItemStatus, string> = {
  queued: 'Queued',
  uploading: 'Uploading',
  saved: 'Saved',
  error: 'Error',
};

export function UploadStatusPill({ status }: { status: UploadItemStatus }) {
  const color =
    status === 'saved'
      ? SUCCESS_INK
      : status === 'error'
        ? DANGER_INK
        : status === 'uploading'
          ? GOLD
          : MUTED;
  return (
    <span
      data-testid="upload-item-status"
      data-status={status}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.25rem',
        fontSize: typography.xxs,
        fontWeight: 700,
        padding: '0.14rem 0.48rem',
        borderRadius: 999,
        border: `1px solid ${BORDER}`,
        background: BG_MUTED,
        color,
        flexShrink: 0,
      }}
    >
      {status === 'saved' ? <Check size={11} aria-hidden /> : null}
      {STATUS_LABEL[status]}
    </span>
  );
}

interface BatchUploadQueueProps {
  items: StagedUploadItem[];
  uploading: boolean;
  onUpdateTarget: (id: string, next: UploadTarget) => void;
  onRemoveItem: (id: string) => void;
}

export function BatchUploadQueue({
  items,
  uploading,
  onUpdateTarget,
  onRemoveItem,
}: BatchUploadQueueProps) {
  const [editingId, setEditingId] = useState<string | null>(null);

  return (
    <ul
      data-testid="staged-batch-list"
      style={{
        listStyle: 'none',
        margin: 0,
        padding: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        maxHeight: '18rem',
        overflowY: 'auto',
      }}
    >
      {items.map((item) => {
        const isEditing = editingId === item.id;
        const locked = uploading || item.status === 'saved';
        const destination = uploadDestinationLabel(item.target);
        return (
          <li
            key={item.id}
            data-testid="staged-batch-item"
            style={{
              border: `1px solid ${BORDER}`,
              borderRadius: 10,
              padding: '0.55rem 0.65rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
              background: 'var(--ml-color-bg-surface, #f8fafc)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: typography.xs,
                    fontWeight: 700,
                    color: INK,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.file.name}
                </div>
                <div style={{ fontSize: typography.xxs, color: MUTED }}>
                  {formatFileSize(item.file.size)}
                </div>
              </div>

              <UploadStatusPill status={item.status} />

              {!locked ? (
                <button
                  type="button"
                  aria-label={`Remove ${item.file.name}`}
                  onClick={() => onRemoveItem(item.id)}
                  style={{
                    display: 'inline-grid',
                    placeItems: 'center',
                    width: 26,
                    height: 26,
                    borderRadius: 6,
                    border: `1px solid ${BORDER}`,
                    background: 'transparent',
                    color: MUTED,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Trash2 size={13} aria-hidden />
                </button>
              ) : null}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.4rem',
              }}
            >
              <button
                type="button"
                disabled={locked}
                aria-expanded={isEditing}
                aria-label={`Destination for ${item.file.name}: ${destination}`}
                onClick={() => setEditingId((prev) => (prev === item.id ? null : item.id))}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.2rem 0.55rem',
                  borderRadius: 999,
                  border: `1px solid ${BORDER_STRONG}`,
                  background: item.target.discipline ? GOLD_SOFT : 'transparent',
                  color: item.target.discipline ? GOLD : MUTED,
                  fontSize: typography.xxs,
                  fontWeight: 700,
                  cursor: locked ? 'default' : 'pointer',
                }}
              >
                <span>{destination}</span>
                {!locked ? (
                  isEditing ? (
                    <ChevronUp size={12} aria-hidden />
                  ) : (
                    <ChevronDown size={12} aria-hidden />
                  )
                ) : null}
              </button>
              {item.overridden ? (
                <span style={{ fontSize: typography.xxs, color: MUTED }}>Adjusted</span>
              ) : null}
            </div>

            {isEditing && !locked ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                  paddingTop: '0.2rem',
                }}
              >
                <UploadDestinationFields
                  target={item.target}
                  disabled={locked}
                  onChange={(next) => onUpdateTarget(item.id, next)}
                />
              </div>
            ) : null}

            {item.status === 'error' && item.errorMessage ? (
              <p role="alert" style={{ margin: 0, fontSize: typography.xxs, color: DANGER_INK }}>
                {item.errorMessage}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
