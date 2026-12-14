/**
 * Audit row detail: the OUTPUT of the work (executed result / resolution note
 * for work items, before-after diff for audit rows) and who did it, with an
 * EntityChip deep link to the produced record. Renders ONLY the typed output
 * fields; internal reasoning never appears because the server projects it out
 * and this view reads nothing but the typed contract.
 */
import React from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';

import { radius, typography } from '@styles/tokens';
import type { OrgActivityDetailResult, OrgActivityJson } from '@api';
import { buildAuditSummary } from './auditSummaries';
import { CHIP_KIND_TAB, resolveAuditEntityChip } from './auditEntityLinks';
import { MemoryActionButton } from '../memories/MemoryActionButton';
import { HUB_TOKENS, hubPanelStyle } from '../knowledgeHubTokens';

export interface AuditDetailViewProps {
  detail: OrgActivityDetailResult;
  onBack: () => void;
  /** Host nav callback; chips navigate to the owning workspace tab. */
  setActiveTab?: (tabId: string) => void;
}

function JsonBlock({ label, value }: { label: string; value: OrgActivityJson | null }) {
  if (value === null || value === undefined) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <span
        style={{ fontSize: typography.xs, fontWeight: typography.bold, color: HUB_TOKENS.muted }}
      >
        {label}
      </span>
      <pre
        style={{
          margin: 0,
          padding: '0.7rem 0.85rem',
          borderRadius: radius.lg,
          background: 'rgba(26, 26, 23, 0.04)',
          border: `1px solid ${HUB_TOKENS.borderSubtle}`,
          fontSize: typography.xs,
          color: HUB_TOKENS.ink,
          overflowX: 'auto',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

export function AuditDetailView({ detail, onBack, setActiveTab }: AuditDetailViewProps) {
  const { row, output } = detail;
  const actorName = row.isAgent || !row.actor ? 'Phil' : row.actor.fullName || 'A teammate';
  const chip = resolveAuditEntityChip(row);
  const chipTab = chip ? CHIP_KIND_TAB[chip.kind] : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div>
        <MemoryActionButton
          label="Back to activity"
          tone="neutral"
          icon={ArrowLeft}
          onClick={onBack}
        />
      </div>

      <section aria-label="What happened" style={{ ...hubPanelStyle, gap: '0.5rem' }}>
        <h3
          style={{
            margin: 0,
            fontFamily: typography.serif,
            fontSize: typography.lg,
            fontWeight: typography.bold,
            color: HUB_TOKENS.ink,
          }}
        >
          {buildAuditSummary(row)}
        </h3>
        <dl
          style={{
            margin: 0,
            display: 'grid',
            gridTemplateColumns: 'auto 1fr',
            columnGap: '0.75rem',
            rowGap: '0.3rem',
            fontSize: typography.sm,
            color: HUB_TOKENS.muted,
          }}
        >
          <dt style={{ fontWeight: typography.bold }}>Who</dt>
          <dd style={{ margin: 0, color: HUB_TOKENS.ink }}>{actorName}</dd>
          <dt style={{ fontWeight: typography.bold }}>When</dt>
          <dd style={{ margin: 0 }}>{new Date(row.occurredAt).toLocaleString()}</dd>
          <dt style={{ fontWeight: typography.bold }}>Action</dt>
          <dd style={{ margin: 0, fontFamily: typography.familyMono }}>{row.actionName}</dd>
          {row.status ? (
            <>
              <dt style={{ fontWeight: typography.bold }}>Status</dt>
              <dd style={{ margin: 0 }}>{row.status.replace(/_/g, ' ')}</dd>
            </>
          ) : null}
        </dl>
        {chip ? (
          <div>
            <button
              type="button"
              onClick={() => {
                if (chipTab && setActiveTab) setActiveTab(chipTab);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.65rem',
                borderRadius: radius.pill,
                border: `1px solid ${HUB_TOKENS.borderStrong}`,
                background: HUB_TOKENS.bgSurface,
                color: HUB_TOKENS.ink,
                fontFamily: typography.family,
                fontSize: typography.xs,
                fontWeight: typography.bold,
                cursor: chipTab && setActiveTab ? 'pointer' : 'default',
              }}
            >
              <ExternalLink size={12} aria-hidden />
              {chip.label}
            </button>
          </div>
        ) : null}
      </section>

      <section aria-label="Output" style={{ ...hubPanelStyle, gap: '0.65rem' }}>
        <h4
          style={{
            margin: 0,
            fontFamily: typography.serif,
            fontSize: typography.md,
            fontWeight: typography.bold,
            color: HUB_TOKENS.ink,
          }}
        >
          Output
        </h4>

        {output.kind === 'work_item' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div
              style={{
                fontSize: typography.base,
                fontWeight: typography.bold,
                color: HUB_TOKENS.ink,
              }}
            >
              {output.title}
            </div>
            {output.description ? (
              <p style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.muted }}>
                {output.description}
              </p>
            ) : null}
            <div style={{ fontSize: typography.sm, color: HUB_TOKENS.muted }}>
              Status: {output.status.replace(/_/g, ' ')}
              {output.approvedBy ? ` · Approved by ${output.approvedBy}` : ''}
              {output.executedAt ? ` · Ran ${new Date(output.executedAt).toLocaleString()}` : ''}
            </div>
            {output.resolutionNote ? (
              <p style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.ink }}>
                Resolution: {output.resolutionNote}
              </p>
            ) : null}
            <JsonBlock label="Result" value={output.executedResult} />
            {!output.resolutionNote && output.executedResult === null ? (
              <p style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.muted }}>
                No recorded output yet.
              </p>
            ) : null}
          </div>
        ) : null}

        {output.kind === 'audit_diff' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {output.auditDecision ? (
              <div style={{ fontSize: typography.sm, color: HUB_TOKENS.ink }}>
                Decision: {output.auditDecision}
              </div>
            ) : null}
            <JsonBlock label="Before" value={output.originalData} />
            <JsonBlock label="After" value={output.proposedData} />
            {output.originalData === null && output.proposedData === null ? (
              <p style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.muted }}>
                No before-after record for this action.
              </p>
            ) : null}
          </div>
        ) : null}

        {output.kind === 'none' ? (
          <p style={{ margin: 0, fontSize: typography.sm, color: HUB_TOKENS.muted }}>
            No output on record for this activity.
          </p>
        ) : null}
      </section>
    </div>
  );
}
