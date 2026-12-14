/**
 * Shared Compliance -> Workspace Side Portal live-draft bridge and CSV helper.
 * Routes compliance packets with Compliance domain metadata and #0f766e teal accent,
 * keeping card popups open when the inline Side Portal workbench slot is mounted.
 */
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';

export type ComplianceSidePortalDraftInput = SidePortalLiveDraftPayload & {
  domainLabel?: 'Compliance';
  accentHex?: '#0f766e';
  artifactKind?: 'compliance-packet';
  bodyLabel?: string;
};

const INLINE_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot';

export function openComplianceSidePortalDraft(
  payload: ComplianceSidePortalDraftInput,
  closePopup?: () => void,
): ComplianceSidePortalDraftInput {
  const enriched: ComplianceSidePortalDraftInput = {
    ...payload,
    domainLabel: payload.domainLabel ?? 'Compliance',
    accentHex: payload.accentHex ?? '#0f766e',
  };
  const liveDraft: SidePortalLiveDraftPayload = enriched;
  openSidePortal({ action: 'open', tab: 'live_draft', liveDraft });

  const hasInlineSlot =
    typeof document !== 'undefined' && Boolean(document.getElementById(INLINE_WORKBENCH_SLOT_ID));
  if (!hasInlineSlot) {
    closePopup?.();
  }
  return enriched;
}

export function buildComplianceCardBriefDraft(
  cardKey: string,
  cardTitle: string,
  orgName?: string,
): ComplianceSidePortalDraftInput {
  const resolvedOrg = orgName && orgName.trim().length > 0 ? orgName.trim() : 'Your organization';
  return {
    id: `compliance-brief-${cardKey}`,
    kind: 'donor_brief',
    artifactKind: 'compliance-packet',
    bodyLabel: `${cardTitle} Compliance Brief`,
    title: `${cardTitle} Compliance Brief`,
    audienceLabel: 'Leadership & Governance Review',
    subject: `${resolvedOrg}: ${cardTitle} compliance standing`,
    fallbackBody: [
      `${cardTitle} Compliance Brief (${resolvedOrg})`,
      '',
      `Scope: Grounded review of ${cardTitle} records in Mindlight Compliance.`,
      '- Evaluated strictly from recorded filings, policy attestations, and verification checks.',
      '- Unchecked items remain explicitly marked until leadership records evidence.',
      '- Recommended next step: open the card workbench to confirm pending items or export the audit log.',
    ].join('\n'),
    prompt: `What is on record for ${cardTitle} in Compliance for ${resolvedOrg}, and what needs our attention? Cite only verified compliance records and state what is unchecked.`,
    citations: ['Mindlight Compliance Engine', `Compliance Card: ${cardTitle}`],
    autoStream: true,
  };
}

function escapeCsvCell(raw: string): string {
  const safeFormula = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safeFormula)) {
    return `"${safeFormula.replace(/"/g, '""')}"`;
  }
  return safeFormula;
}

export function triggerCsvDownload(
  filename: string,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): string {
  const csv = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')).join('\r\n');
  if (
    typeof document !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(href);
    }
  }
  return csv;
}
