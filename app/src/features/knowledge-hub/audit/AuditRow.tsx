/**
 * One audit feed row: contributor avatar (photo, initials fallback, or Phil's
 * gold Brain identity for agent rows), workspace icon chip tinted with the
 * workspace accent, one-line no-PII summary, and timestamp. Stacks the avatar
 * above the summary on narrow viewports via flex wrap.
 */
import React from 'react';
import { Brain } from 'lucide-react';

import { radius, typography } from '@styles/tokens';
import { resolveProfileAvatarSrc } from '@lib/profileAvatar';
import type { OrgActivityRow } from '@api';
import { auditWorkspacePresentation, resolveAuditWorkspace } from './actionWorkspaceMap';
import { auditStatusLabel, buildAuditSummary } from './auditSummaries';
import { HUB_TOKENS } from '../knowledgeHubTokens';

export interface AuditRowProps {
  row: OrgActivityRow;
  onOpen: (row: OrgActivityRow) => void;
}

function tint(hex: string, alpha: number): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return `rgba(139, 108, 47, ${alpha})`;
  const value = Number.parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${alpha})`;
}

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function AuditRow({ row, onOpen }: AuditRowProps) {
  const workspace = resolveAuditWorkspace(row);
  const presentation = auditWorkspacePresentation(workspace);
  const WorkspaceIcon = presentation.icon;
  const summary = buildAuditSummary(row);
  const statusLabel = auditStatusLabel(row);
  const isPhil = row.isAgent || (!row.actor && row.source === 'governance');
  const actorName = isPhil ? 'Phil' : row.actor?.fullName || 'A teammate';

  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      aria-label={`${actorName}: ${summary}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        flexWrap: 'wrap',
        width: '100%',
        textAlign: 'left',
        padding: '0.7rem 0.85rem',
        border: `1px solid ${HUB_TOKENS.borderSubtle}`,
        borderRadius: radius.xl,
        background: HUB_TOKENS.card,
        cursor: 'pointer',
        fontFamily: typography.family,
      }}
    >
      {isPhil ? (
        <span
          aria-hidden
          data-testid="audit-row-phil-identity"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '34px',
            height: '34px',
            borderRadius: radius.full,
            background: HUB_TOKENS.goldSoft,
            color: HUB_TOKENS.gold,
            flexShrink: 0,
          }}
        >
          <Brain size={17} />
        </span>
      ) : (
        <img
          src={resolveProfileAvatarSrc({
            avatarUrl: row.actor?.avatarUrl ?? null,
            fullName: row.actor?.fullName ?? null,
          })}
          alt=""
          width={34}
          height={34}
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            objectFit: 'cover',
            flexShrink: 0,
          }}
        />
      )}

      <span
        title={presentation.label}
        data-testid="audit-row-workspace-chip"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '28px',
          height: '28px',
          borderRadius: radius.lg,
          background: tint(presentation.accentHex, 0.14),
          color: presentation.accentHex,
          flexShrink: 0,
        }}
      >
        <WorkspaceIcon size={14} aria-hidden />
      </span>

      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
        <span
          style={{
            fontSize: typography.base,
            fontWeight: typography.semibold,
            color: HUB_TOKENS.ink,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <strong style={{ fontWeight: typography.bold }}>{actorName}</strong> {summary}
        </span>
        <span style={{ fontSize: typography.xs, color: HUB_TOKENS.muted }}>
          {formatWhen(row.occurredAt)}
        </span>
      </span>

      {statusLabel ? (
        <span
          style={{
            fontSize: typography.xs,
            fontWeight: typography.bold,
            color: HUB_TOKENS.gold,
            background: HUB_TOKENS.goldSoft,
            borderRadius: radius.pill,
            padding: '0.15rem 0.55rem',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {statusLabel}
        </span>
      ) : null}
    </button>
  );
}
