/**
 * Shared Side Portal live artifact builders, CSV export helper, and scene-native
 * styles for the Grants library group (`library`, `playbooks`, `audit`).
 * No em dashes.
 */
import type { CSSProperties } from 'react';
import type { AuditEvent } from '@api';
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import {
  GRANTS_ACCENT,
  GRANT_WORKSPACE_TOKENS as T,
  ON_ACCENT,
  SUCCESS_BORDER,
  SUCCESS_SOFT,
} from '../../../workspace-v2/grantWorkspaceTokens';
import {
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';

export type LibraryLiveDraftPayload = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  eyebrowLabel?: string;
  bodyLabel?: string;
  artifactKind?: 'grant-section' | 'funder-report';
};

export const GRANTS_LIBRARY_ACCENT = '#9b59b6';

export function launchLibrarySidePortalDraft(
  payload: LibraryLiveDraftPayload,
  closePopup?: () => void,
): void {
  openSidePortal({ action: 'open', tab: 'live_draft', liveDraft: payload });
  if (
    typeof document !== 'undefined' &&
    !document.getElementById('ml-side-portal-card-workbench-slot')
  ) {
    closePopup?.();
  }
}

function makeGrantBriefDraft(fields: {
  id: string;
  title: string;
  subject: string;
  eyebrowLabel: string;
  bodyLabel: string;
  fallbackBody: string;
  prompt: string;
  citations: string[];
}): LibraryLiveDraftPayload {
  return {
    ...fields,
    kind: 'donor_brief',
    domainLabel: 'Grants',
    accentHex: GRANTS_LIBRARY_ACCENT,
    artifactKind: 'grant-section',
    autoStream: true,
  };
}

export function buildTailoredBoilerplateDraft(input: {
  id: string;
  label: string;
  text: string;
  category: string;
  sourceTag: string;
}): LibraryLiveDraftPayload {
  const cleanText = input.text.trim();
  const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
  return makeGrantBriefDraft({
    id: `grant-library-tailor-${input.id}`,
    title: `Tailored Grant Answer: ${input.label}`,
    subject: `Grant Section Draft: ${input.label}`,
    eyebrowLabel: 'Approved Answer Library · Live Phil Stage',
    bodyLabel: 'Tailored Grant Answer',
    fallbackBody: `Section: ${input.label}\nSource Provenance: ${input.sourceTag} (${input.category})\n\n${cleanText}\n\nOperator review note: Verify character count and funder outcomes before package approval.`,
    prompt: `Tailor our approved grant library answer "${input.label}" (source tag: ${input.sourceTag}; category: ${input.category}) into a crisp, funder-ready grant narrative section strictly from this approved text:\n\n${cleanText}`,
    citations: [
      `Approved library answer: ${input.label}`,
      `Category: ${input.category}`,
      `Source tag: ${input.sourceTag}`,
      `Recorded length: ${wordCount} words`,
    ],
  });
}

export function buildGrantReadinessDraft(input: {
  nonprofitId: string;
  checkedLabels: string[];
  uncheckedLabels: string[];
  standingRuleNote: string;
  activePlaybookLabel: string | null;
}): LibraryLiveDraftPayload {
  const verifiedSummary =
    input.checkedLabels.length > 0
      ? `Verified checks (${input.checkedLabels.length}): ${input.checkedLabels.join(', ')}`
      : 'Verified checks: none checked yet';
  const openSummary =
    input.uncheckedLabels.length > 0
      ? `Open items requiring completion (${input.uncheckedLabels.length}): ${input.uncheckedLabels.join(', ')}`
      : 'All four pre-submission compliance checks are verified';
  const rule = input.standingRuleNote.trim();
  const guidance = input.activePlaybookLabel ?? 'Organization baseline rules';
  return makeGrantBriefDraft({
    id: `grant-readiness-review-${input.nonprofitId || 'org'}`,
    title: 'Pre-Submission Grant Readiness Review',
    subject: 'Pre-Submission Grant Readiness & Compliance Review',
    eyebrowLabel: 'Pre-Submission Readiness · Live Phil Stage',
    bodyLabel: 'Grant Readiness Review',
    fallbackBody: `Pre-Submission Grant Readiness & Playbook Review\n\n${verifiedSummary}\n${openSummary}\nActive Guidance: ${guidance}\nStanding Rule Note: ${rule || 'Require named human approval prior to external submission.'}`,
    prompt: `Stream a concise Pre-Submission Grant Readiness Review for our team. ${verifiedSummary}. ${openSummary}. Active guidance: ${guidance}. ${rule ? `Standing rule: ${rule}.` : ''} Highlight any missing compliance items before human sign-off.`,
    citations: [
      verifiedSummary,
      openSummary,
      ...(input.activePlaybookLabel ? [`Published playbook: ${input.activePlaybookLabel}`] : []),
      ...(rule ? [`Standing organization rule: ${rule}`] : []),
    ],
  });
}

export function buildGovernanceAttestationDraft(input: {
  nonprofitId: string;
  filterLabel: string;
  events: readonly AuditEvent[];
  applications: readonly EnrichedApplicationRow[];
}): LibraryLiveDraftPayload {
  const approvalCount = input.events.filter((e) => e.eventType === 'approval').length;
  const submissionCount = input.events.filter((e) => e.eventType === 'export').length;
  const editCount = input.events.filter(
    (e) => e.eventType === 'edit' || e.eventType === 'draft',
  ).length;
  const topCitations = input.events.slice(0, 3).map((ev) => {
    const appRow = input.applications.find((row) => row.id === ev.applicationId);
    const appName = appRow
      ? applicationTitle(appRow)
      : `Application ${ev.applicationId.slice(0, 8)}`;
    return `Audit ${ev.id.slice(0, 8)} (${ev.eventType}) on ${appName}: ${ev.summary}`;
  });
  const entriesBlock =
    topCitations.length > 0
      ? `Recent Append-Only Entries:\n${topCitations.map((l) => `- ${l}`).join('\n')}`
      : 'No matching audit events recorded in this filter scope yet.';
  return makeGrantBriefDraft({
    id: `grant-governance-attestation-${input.nonprofitId || 'org'}-${input.filterLabel.toLowerCase()}`,
    title: `Grant Governance Attestation (${input.filterLabel})`,
    subject: `Grant Governance Audit Attestation: ${input.filterLabel}`,
    eyebrowLabel: 'Grant Governance Attestation · Live Phil Stage',
    bodyLabel: 'Grant Governance Attestation',
    fallbackBody: `Grant Governance Audit Attestation (${input.filterLabel})\n\nRecorded Events Inspected: ${input.events.length}\nApprovals: ${approvalCount} · Submissions & Exports: ${submissionCount} · Edits & Drafts: ${editCount}\n\n${entriesBlock}`,
    prompt: `Stage a formal Grant Governance Attestation memo summarizing our organization's append-only grant audit trail (${input.filterLabel}: ${input.events.length} events; ${approvalCount} approvals, ${submissionCount} submissions/exports, ${editCount} edits). Cite only recorded audit events.`,
    citations: [
      `Audit scope: ${input.filterLabel} (${input.events.length} recorded events)`,
      `Breakdown: ${approvalCount} approvals, ${submissionCount} submissions/exports, ${editCount} edits`,
      ...topCitations,
    ],
  });
}

function escapeCsvCell(raw: string): string {
  const safeFormula = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safeFormula) ? `"${safeFormula.replace(/"/g, '""')}"` : safeFormula;
}

export function buildAuditEventsCsv(
  events: readonly AuditEvent[],
  applications: readonly EnrichedApplicationRow[],
): string {
  const header = 'event_id,created_at,event_type,application,actor_id,summary';
  const rows = events.map((ev) => {
    const appRow = applications.find((item) => item.id === ev.applicationId);
    const appLabel = appRow
      ? applicationTitle(appRow)
      : `Application ${ev.applicationId.slice(0, 8)}`;
    return [ev.id, ev.createdAt, ev.eventType, appLabel, ev.actorId ?? 'system', ev.summary]
      .map(escapeCsvCell)
      .join(',');
  });
  return [header, ...rows].join('\n');
}

export function downloadCsvFile(filename: string, csvText: string): boolean {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  const href = URL.createObjectURL(new Blob([csvText], { type: 'text/csv;charset=utf-8;' }));
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(href);
  return true;
}

const BTN_BASE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  borderRadius: '999px',
  cursor: 'pointer',
  minHeight: '34px',
};

export const LIBRARY_DESK_STYLES = {
  shell: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.7rem',
    padding: '0.85rem 0.95rem',
    borderRadius: '12px',
    border: `1px solid ${T.borderStrong}`,
    background: T.bgSurface,
    color: T.ink,
  } satisfies CSSProperties,
  eyebrow: {
    fontSize: '0.68rem',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: T.muted,
    margin: 0,
  } satisfies CSSProperties,
  heading: {
    fontSize: '0.96rem',
    fontWeight: 600,
    color: T.ink,
    margin: 0,
  } satisfies CSSProperties,
  rowCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    padding: '0.65rem 0.75rem',
    borderRadius: '10px',
    border: `1px solid ${T.borderSubtle}`,
    background: T.card,
  } satisfies CSSProperties,
  input: {
    padding: '0.42rem 0.6rem',
    borderRadius: '8px',
    border: `1px solid ${T.borderStrong}`,
    background: T.card,
    color: T.ink,
    fontSize: '0.82rem',
    minHeight: '34px',
  } satisfies CSSProperties,
  primaryBtn: {
    ...BTN_BASE,
    padding: '0.42rem 0.8rem',
    border: `1px solid ${GRANTS_ACCENT}`,
    background: GRANTS_ACCENT,
    color: ON_ACCENT,
    fontSize: '0.76rem',
    fontWeight: 700,
  } satisfies CSSProperties,
  portalBtn: {
    ...BTN_BASE,
    padding: '0.38rem 0.72rem',
    border: `1px solid ${GRANTS_ACCENT}`,
    background: T.goldSoft,
    color: T.ink,
    fontSize: '0.75rem',
    fontWeight: 700,
  } satisfies CSSProperties,
  pillBtn: (active: boolean): CSSProperties => ({
    ...BTN_BASE,
    padding: '0.3rem 0.65rem',
    minHeight: '32px',
    border: `1px solid ${active ? GRANTS_ACCENT : T.borderStrong}`,
    background: active ? T.goldSoft : T.card,
    color: T.ink,
    fontSize: '0.74rem',
    fontWeight: active ? 700 : 500,
  }),
  receiptBanner: {
    padding: '0.45rem 0.65rem',
    borderRadius: '8px',
    border: `1px solid ${SUCCESS_BORDER}`,
    background: SUCCESS_SOFT,
    color: T.ink,
    fontSize: '0.78rem',
    fontWeight: 600,
  } satisfies CSSProperties,
} as const;
