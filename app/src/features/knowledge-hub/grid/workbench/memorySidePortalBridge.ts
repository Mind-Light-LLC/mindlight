/**
 * Bridge between Memory card workbenches and WorkspaceSidePortal (`live_draft` tab),
 * plus governance/page payload builders and RFC-4180 CSV export.
 */
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import type { MemoryEntry, TeamMember } from '../../types';
import {
  programsFace,
  teamFace,
  whoFace,
  yearlyFace,
  type MemoryOrgRow,
  type MemoryProgram,
} from '../memoryFaces';

export const MEMORY_PORTAL_ACCENT_HEX = '#52525b';
export const MEMORY_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot';

export type MemorySidePortalDraftInput = SidePortalLiveDraftPayload & {
  domainLabel?: 'Memory';
  accentHex?: string;
  artifactKind?: 'workspace-draft';
  bodyLabel?: string;
};

export function openMemorySidePortalDraft(
  payload: MemorySidePortalDraftInput,
  closePopup?: () => void,
): MemorySidePortalDraftInput {
  const resolved: MemorySidePortalDraftInput = {
    ...payload,
    domainLabel: payload.domainLabel ?? 'Memory',
    accentHex: payload.accentHex ?? MEMORY_PORTAL_ACCENT_HEX,
  };
  if (typeof openSidePortal === 'function') {
    openSidePortal({
      action: 'open',
      tab: 'live_draft',
      liveDraft: resolved,
    });
  }
  if (typeof document === 'undefined' || !document.getElementById(MEMORY_WORKBENCH_SLOT_ID)) {
    closePopup?.();
  }
  return resolved;
}

export function buildModuleAskPhilDraft(params: {
  cardKey: string;
  cardTitle: string;
  org?: MemoryOrgRow | null;
  programs?: readonly MemoryProgram[];
  team?: readonly TeamMember[];
  now?: Date;
}): MemorySidePortalDraftInput {
  const now = params.now ?? new Date();
  const orgName = typeof params.org?.name === 'string' ? params.org.name.trim() : '';
  const orgLabel = orgName || 'Organization Record';
  const who = whoFace(params.org ?? null, now);
  const yearly = yearlyFace(params.org ?? null, now);
  const programs = programsFace(params.programs ?? []);
  const team = teamFace(params.team ?? []);

  const citations: string[] = [`Memory card: ${params.cardTitle}`];
  const lines: string[] = [`Memory Fact Sheet: ${params.cardTitle} (${orgLabel})`, ''];

  if (who?.headline) {
    lines.push(`Mission: ${who.headline}`);
    citations.push(who.when);
  }
  if (yearly && yearly.figures.length > 0) {
    lines.push(
      `Yearly figures (${yearly.year ?? 'year not recorded'}): ${yearly.figures
        .map((f) => `${f.label} ${f.value}`)
        .join(' · ')}`,
    );
    citations.push(yearly.when);
  }
  if (programs) {
    lines.push(
      `Programs: ${programs.running} running${programs.names.length > 0 ? ` (${programs.names.join(', ')})` : ''}`,
    );
    citations.push(programs.when);
  }
  if (team) {
    lines.push(`Roster: ${team.board} board · ${team.staff} staff · ${team.volunteers} volunteers`);
    citations.push(team.when);
  }
  if (lines.length === 2) {
    lines.push(
      `No verified values are recorded under ${params.cardTitle} yet. Review the source tab or add verified facts before external use.`,
    );
  }

  return {
    id: `memory-ask-${params.cardKey}`,
    kind: 'donor_brief',
    artifactKind: 'workspace-draft',
    bodyLabel: 'Memory Fact Sheet',
    domainLabel: 'Memory',
    accentHex: MEMORY_PORTAL_ACCENT_HEX,
    title: `Memory Fact Sheet · ${params.cardTitle}`,
    donorName: orgLabel,
    subject: `Memory Fact Sheet: ${params.cardTitle}`,
    fallbackBody: lines.join('\n'),
    prompt: `Prepare a concise, strictly cited Memory Fact Sheet for ${params.cardTitle} at ${orgLabel}. Highlight verified facts on record and flag anything missing or out of date without guessing.`,
    citations,
    autoStream: true,
  };
}

export function buildMemoryDigestDraft(params: {
  candidates: readonly MemoryEntry[];
  savedFacts: readonly string[];
  orgName?: string | null;
}): MemorySidePortalDraftInput {
  const orgLabel = (params.orgName ?? '').trim() || 'Organization Memory';
  const candidateLines = params.candidates
    .map((entry, idx) => `${idx + 1}. [Pending review] ${(entry.content ?? '').trim()}`)
    .filter((line) => !line.endsWith('[Pending review] '));
  const savedLines = params.savedFacts
    .map((fact, idx) => `${idx + 1}. [Verified] ${fact.trim()}`)
    .filter((line) => !line.endsWith('[Verified] '));

  const sections: string[] = [
    `Memory Digest · ${orgLabel}`,
    '',
    savedLines.length > 0
      ? ['Verified facts saved to organization memory:', ...savedLines].join('\n')
      : 'Verified facts saved in this session: none yet.',
    '',
    candidateLines.length > 0
      ? ['Candidate notes heard in Chats awaiting human confirmation:', ...candidateLines].join(
          '\n',
        )
      : 'Candidate notes awaiting confirmation: none waiting.',
  ];

  return {
    id: 'memory-confirm-digest',
    kind: 'donor_brief',
    artifactKind: 'workspace-draft',
    bodyLabel: 'Memory Digest',
    domainLabel: 'Memory',
    accentHex: MEMORY_PORTAL_ACCENT_HEX,
    title: 'Memory Digest · Candidate & Verified Notes',
    donorName: orgLabel,
    subject: `Memory Digest: ${orgLabel}`,
    fallbackBody: sections.join('\n'),
    prompt: `Summarize the ${savedLines.length} verified organization facts and ${candidateLines.length} pending candidate notes for ${orgLabel}. Keep confirmed facts strictly separated from unconfirmed candidates.`,
    citations: [
      `Pending candidate notes: ${candidateLines.length}`,
      `Newly verified facts in session: ${savedLines.length}`,
    ],
    autoStream: true,
  };
}

export function buildGovernanceRulesBriefDraft(params: {
  workingRules: readonly MemoryEntry[];
  routingRules: ReadonlyArray<{ key: string; text: string }>;
  pausedIds?: ReadonlySet<string>;
}): MemorySidePortalDraftInput {
  const paused = params.pausedIds ?? new Set<string>();
  const activeLines = params.workingRules
    .filter((entry) => !paused.has(entry.id))
    .map((entry, idx) => `${idx + 1}. ${(entry.content ?? '').trim()}`);
  const routingLines = params.routingRules.map(
    (rule) => `- ${rule.key.replace(/[_-]+/g, ' ')}: ${rule.text}`,
  );
  const pausedLines = params.workingRules
    .filter((entry) => paused.has(entry.id))
    .map((entry) => `- [Paused] ${(entry.content ?? '').trim()}`);

  const citations: string[] = [
    `Active house rules: ${activeLines.length}`,
    `Team capability routing rules: ${routingLines.length}`,
    ...(pausedLines.length > 0 ? [`Paused house rules: ${pausedLines.length}`] : []),
  ];

  const body = [
    'Standing Governance Rules Brief',
    '',
    activeLines.length > 0
      ? ['Standing language and memory boundaries:', ...activeLines].join('\n')
      : 'No active standing language rules recorded yet.',
    '',
    routingLines.length > 0
      ? ['Approval and capability routing:', ...routingLines].join('\n')
      : 'No capability routing assignments configured yet.',
    ...(pausedLines.length > 0 ? ['', 'Temporarily paused rules:', ...pausedLines] : []),
  ].join('\n');

  return {
    id: 'memory-governance-rules-brief',
    kind: 'donor_brief',
    artifactKind: 'workspace-draft',
    bodyLabel: 'Standing Governance Rules Brief',
    domainLabel: 'Memory',
    accentHex: MEMORY_PORTAL_ACCENT_HEX,
    title: 'Standing Governance Rules Brief',
    donorName: 'Governance & House Rules',
    subject: 'Standing Governance Rules Brief',
    fallbackBody: body,
    prompt:
      'Compile a clear Standing Governance Rules Brief from our active house rules and team approval routing. State only rules on record and do not invent policies.',
    citations,
    autoStream: true,
  };
}

function escapeCsvCell(raw: string): string {
  const safeFormula = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safeFormula) ? `"${safeFormula.replace(/"/g, '""')}"` : safeFormula;
}

export function buildEvidenceCsv(
  headers: readonly [string, string, string],
  rows: ReadonlyArray<readonly [string, string, string]>,
): string {
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function downloadEvidenceCsv(
  filename: string,
  headers: readonly [string, string, string],
  rows: ReadonlyArray<readonly [string, string, string]>,
): string {
  const csv = buildEvidenceCsv(headers, rows);
  if (
    typeof document !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
  }
  return csv;
}
