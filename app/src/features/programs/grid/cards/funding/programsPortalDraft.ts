/**
 * Shared Side Portal live-artifact launcher, CSV export helpers, and Programs
 * teal (#0d9488) workbench UI styles for funding and workspace action desks.
 */
import type { CSSProperties } from 'react';
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import { radius, tint, typography } from '@styles/tokens';

export const PROGRAMS_TEAL_HEX = '#0d9488';

type ProgramsArtifactKind = 'program-story' | 'funder-report';

type ProgramsPortalDraftInput = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  eyebrowLabel?: string;
  bodyLabel?: string;
  artifactKind: ProgramsArtifactKind;
};

export const workbenchStyles = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.85rem',
    marginBottom: '1.2rem',
    padding: '1rem',
    borderRadius: radius.lg,
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-card)',
    color: 'var(--ml-color-text-primary)',
  } satisfies CSSProperties,
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.65rem',
    padding: '0.85rem 1rem',
    borderRadius: radius.lg,
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-card)',
  } satisfies CSSProperties,
  eyebrow: {
    fontSize: typography.xs,
    fontWeight: typography.bold,
    textTransform: 'uppercase',
    letterSpacing: typography.wider,
    color: PROGRAMS_TEAL_HEX,
  } satisfies CSSProperties,
  subcopy: {
    margin: '0.2rem 0 0',
    fontSize: typography.sm,
    color: 'var(--ml-color-text-muted)',
  } satisfies CSSProperties,
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    minHeight: 38,
    padding: '0 0.9rem',
    borderRadius: radius.pill,
    border: `1.5px solid ${PROGRAMS_TEAL_HEX}`,
    background: tint(PROGRAMS_TEAL_HEX, 0.15),
    color: 'var(--ml-color-text-primary)',
    font: 'inherit',
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    cursor: 'pointer',
  } satisfies CSSProperties,
  pill: (active = false): CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    minHeight: 36,
    padding: '0 0.75rem',
    borderRadius: radius.pill,
    border: `1px solid ${active ? PROGRAMS_TEAL_HEX : 'var(--ml-color-border-subtle)'}`,
    background: active ? tint(PROGRAMS_TEAL_HEX, 0.13) : 'transparent',
    color: 'var(--ml-color-text-primary)',
    font: 'inherit',
    fontSize: typography.sm,
    fontWeight: active ? typography.semibold : typography.medium,
    cursor: 'pointer',
  }),
  input: {
    minHeight: 36,
    padding: '0 0.7rem',
    borderRadius: radius.md,
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-color-surface-card)',
    color: 'var(--ml-color-text-primary)',
    font: 'inherit',
    fontSize: typography.sm,
  } satisfies CSSProperties,
  receipt: {
    padding: '0.6rem 0.85rem',
    borderRadius: radius.md,
    border: `1px solid ${PROGRAMS_TEAL_HEX}`,
    background: tint(PROGRAMS_TEAL_HEX, 0.1),
    fontSize: typography.sm,
  } satisfies CSSProperties,
  alert: {
    padding: '0.6rem 0.85rem',
    borderRadius: radius.md,
    border: '1px solid var(--ml-color-danger-ink, #dc2626)',
    fontSize: typography.sm,
  } satisfies CSSProperties,
  rowBetween: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.7rem',
  } satisfies CSSProperties,
  rowTopBetween: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: '0.7rem',
  } satisfies CSSProperties,
  pillRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '0.45rem',
  } satisfies CSSProperties,
  sectionLabel: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: 'var(--ml-color-text-muted)',
  } satisfies CSSProperties,
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.9rem',
    color: 'var(--ml-color-text-primary)',
  } satisfies CSSProperties,
};

export function launchProgramsSidePortal(
  input: ProgramsPortalDraftInput,
  closePopup?: () => void,
): ProgramsPortalDraftInput {
  const payload: ProgramsPortalDraftInput = {
    ...input,
    domainLabel: input.domainLabel ?? 'Programs',
    accentHex: input.accentHex ?? PROGRAMS_TEAL_HEX,
  };
  openSidePortal({ action: 'open', tab: 'live_draft', liveDraft: payload });
  if (
    typeof document !== 'undefined' &&
    !document.getElementById('ml-side-portal-card-workbench-slot')
  ) {
    closePopup?.();
  }
  return payload;
}

export interface PortfolioCsvRow {
  programName: string;
  status: string;
  healthLabel: string;
  budgetUsd: number | null;
  spend90dUsd: number | null;
  participants: number | null;
  costPerParticipantUsd: number | null;
  grantCoveragePct: number | null;
  outcomeSummary: string;
}

function escapeCsvCell(value: string | number | null): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildPortfolioMatrixCsv(rows: readonly PortfolioCsvRow[]): string {
  const header = [
    'Program',
    'Status',
    'Health',
    'Budget (USD)',
    '90d Spend (USD)',
    'Participants',
    'Cost Per Participant (USD)',
    'Grant Coverage (%)',
    'Outcome & Funding Coverage',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.programName,
        r.status,
        r.healthLabel,
        r.budgetUsd,
        r.spend90dUsd,
        r.participants,
        r.costPerParticipantUsd,
        r.grantCoveragePct,
        r.outcomeSummary,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function triggerCsvDownload(filename: string, csvText: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  if (typeof URL.createObjectURL !== 'function') return false;
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(href);
  return true;
}
