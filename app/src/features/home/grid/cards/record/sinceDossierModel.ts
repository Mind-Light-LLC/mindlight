/**
 * Pure categorization, formatting, provenance-pair, and Side Portal draft builders for
 * Home's "Since you last looked" (`dossier-split`) expanded stencil.
 */
import type { OrgActivityRow } from '@api';
import type { DossierSplitModel } from '@features/widgets';
import type { HomeSidePortalDraftPayload } from '../../workbench/homeSidePortalBridge';
import type { SinceRow } from './sinceFace';

export type SinceCategory = 'all' | 'money' | 'programs' | 'filings';
export type SinceViewMode = 'feed' | 'sources';

export const TAB_FOR_DISCIPLINE: Readonly<Record<string, string>> = {
  grants: 'grants',
  donors: 'donors',
  finances: 'financials',
  volunteers: 'team',
  events: 'events',
  campaigns: 'campaigns',
  programs: 'programs',
  team: 'team',
  workspace: 'home:phil',
};

const SOURCE_LABELS: Readonly<Record<OrgActivityRow['source'], string>> = {
  governance: 'Governance ledger',
  audit: 'Workspace audit',
  trail: 'Activity trail',
};

export function isGiftOrDonorChange(row: SinceRow, raw: OrgActivityRow | undefined): boolean {
  const combined = `${raw?.targetType ?? ''} ${raw?.actionName ?? ''} ${row.title}`.toLowerCase();
  return /(donor|gift|donation|pledge|contribution|thank)/.test(combined);
}

export function classifySinceRow(
  row: SinceRow,
  raw: OrgActivityRow | undefined,
): Exclude<SinceCategory, 'all'> | null {
  if (
    row.disciplineKey === 'donors' ||
    row.disciplineKey === 'finances' ||
    row.disciplineKey === 'campaigns'
  ) {
    return 'money';
  }
  if (
    row.disciplineKey === 'programs' ||
    row.disciplineKey === 'events' ||
    row.disciplineKey === 'volunteers'
  ) {
    return 'programs';
  }
  const filingSig = `${raw?.targetType ?? ''} ${raw?.actionName ?? ''} ${row.title}`.toLowerCase();
  if (
    row.disciplineKey === 'grants' ||
    /(filing|990|compliance|tax|deadline|obligation|report)/.test(filingSig)
  ) {
    return 'filings';
  }
  return null;
}

export function formatSinceBadge(
  row: SinceRow,
  raw: OrgActivityRow | undefined,
  reviewed: boolean,
): string {
  if (reviewed) return 'Reviewed';
  const rawAmt = raw?.details?.amount;
  if (typeof rawAmt === 'number' && Number.isFinite(rawAmt) && rawAmt > 0) {
    return `$${Math.round(rawAmt).toLocaleString('en-US')}`;
  }
  const status = (row.status ?? '').toLowerCase();
  if (status === 'pending' || status === 'needs_approval' || status === 'staged') {
    return 'Needs review';
  }
  return row.disciplineLabel;
}

function formatRecordedTimestamp(row: SinceRow, raw: OrgActivityRow | undefined): string {
  const iso = row.at ?? raw?.occurredAt;
  if (iso) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  }
  return row.when || 'Recent';
}

function humanizeStatus(status: string | null): string {
  if (!status) return 'Recorded';
  const normalized = status.trim().toLowerCase();
  if (normalized === 'needs_approval') return 'Needs approval';
  if (normalized === 'pending' || normalized === 'staged') return 'Pending review';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1).replace(/_/g, ' ');
}

function nextStepForRow(row: SinceRow, giftRelated: boolean, reviewed: boolean): string {
  if (reviewed) return 'Reviewed in this session';
  const status = (row.status ?? '').toLowerCase();
  if (status === 'pending' || status === 'needs_approval' || status === 'staged') {
    return `Review and sign off in ${row.disciplineLabel}`;
  }
  if (giftRelated) return 'Draft a thank-you note or verify donor record';
  return `Open ${row.disciplineLabel} record to verify`;
}

export function buildSinceDossierDetail(
  row: SinceRow,
  raw: OrgActivityRow | undefined,
  viewMode: SinceViewMode,
  reviewed: boolean,
): NonNullable<DossierSplitModel['detail']> {
  const giftRelated = isGiftOrDonorChange(row, raw);
  return {
    eyebrow: viewMode === 'sources' ? 'SOURCE & ACTOR TIE-OUT' : 'PROVENANCE & RECORD TIE-OUT',
    title: row.title,
    subtitle: `${row.disciplineLabel} · ${row.teamImpact}`,
    pairs:
      viewMode === 'sources'
        ? [
            {
              label: 'Recorded by',
              value: row.agentName
                ? `${row.actorName} with ${row.agentName}`
                : row.actorRole
                  ? `${row.actorName} (${row.actorRole})`
                  : row.actorName,
            },
            {
              label: 'Feed origin',
              value: raw ? `${SOURCE_LABELS[raw.source]} · ${raw.actionName}` : 'Workspace record',
            },
            {
              label: 'Record status',
              value: `${humanizeStatus(row.status)}${reviewed ? ' · Reviewed' : ''}`,
            },
            { label: 'Team impact', value: row.teamImpact },
          ]
        : [
            {
              label: 'Record source',
              value: raw ? SOURCE_LABELS[raw.source] : 'Workspace record',
            },
            {
              label: 'Workspace / target',
              value: raw?.targetType
                ? `${row.disciplineLabel} · ${raw.targetType}`
                : row.disciplineLabel,
            },
            {
              label: 'Recorded timestamp',
              value: formatRecordedTimestamp(row, raw),
            },
            {
              label: 'Next recommended step',
              value: nextStepForRow(row, giftRelated, reviewed),
            },
          ],
    actions: [
      {
        id: 'open-record',
        label: `Open ${row.disciplineLabel} record`,
        tone: 'primary',
      },
      {
        id: 'draft-followup',
        label: giftRelated ? 'Draft thank-you' : 'Follow up',
        tone: 'outline',
      },
      {
        id: 'toggle-review',
        label: reviewed ? 'Reviewed' : 'Mark reviewed',
        tone: reviewed ? 'quiet' : 'outline',
      },
    ],
  };
}

export function buildSinceFollowUpDraft(
  row: SinceRow,
  raw: OrgActivityRow | undefined,
): HomeSidePortalDraftPayload {
  const giftRelated = isGiftOrDonorChange(row, raw);
  const timing = row.when ? ` (${row.when})` : '';
  const fallbackBody = giftRelated
    ? [
        'Dear Friend,',
        '',
        `Thank you sincerely for your support recorded on our workspace ledger: ${row.title}${timing}. Your generosity strengthens our community work directly, and we wanted to follow up personally with gratitude.`,
        '',
        'With gratitude,',
      ].join('\n')
    : [
        'Hi team,',
        '',
        `Following up on the recent workspace update: ${row.title}${timing}. Please confirm if any next step or documentation needs review on the record.`,
        '',
        'Best,',
      ].join('\n');

  return {
    id: `home-since-followup-${row.id}`,
    kind: 'stewardship_note',
    artifactKind: 'stewardship-note',
    stewardshipKind: giftRelated ? 'thank_you' : 'check_in',
    title: giftRelated ? `Thank-You Note · ${row.title}` : `Follow-Up Note · ${row.title}`,
    subject: giftRelated ? 'Thank you for your generous support' : `Follow-up: ${row.title}`,
    fallbackBody,
    prompt: giftRelated
      ? `Draft a warm, personal thank-you note grounded strictly in this recorded donor/gift activity: "${row.title}". Do not invent unrecorded gift amounts.`
      : `Draft a concise follow-up note grounded strictly in this recorded workspace activity: "${row.title}".`,
    citations: [
      `Workspace activity (${row.when || 'recent'}): ${row.title}`,
      ...(raw?.targetType ? [`Record target: ${raw.targetType}`] : []),
    ],
    autoStream: true,
  };
}

export function buildSinceDailyDigestDraft(
  nonprofitId: string,
  rows: readonly SinceRow[],
  sinceWindow: string,
  counts: { money: number; programs: number; filings: number },
): HomeSidePortalDraftPayload {
  const lines =
    rows.length > 0
      ? rows
          .slice(0, 8)
          .map((row) => `- ${row.title} (${row.disciplineLabel}, ${row.when || 'Recent'})`)
      : ['- No workspace changes were recorded during this window.'];
  const fallbackBody = [
    `Daily Activity Digest · ${sinceWindow}`,
    '',
    `Verified summary: ${rows.length} ${rows.length === 1 ? 'update' : 'updates'} (${counts.money} money & gifts, ${counts.programs} programs, ${counts.filings} filings).`,
    '',
    'Recorded updates:',
    ...lines,
  ].join('\n');

  return {
    id: `home-since-daily-digest-${nonprofitId}`,
    kind: 'donor_brief',
    artifactKind: 'workspace-draft',
    bodyLabel: 'Home Daily Digest',
    title: 'Daily Activity Digest · Since you last looked',
    subject: `Daily Activity Digest (${rows.length} ${rows.length === 1 ? 'update' : 'updates'})`,
    fallbackBody,
    prompt: `Prepare a concise daily activity digest grounded strictly in these ${rows.length} verified workspace updates (${sinceWindow}). Cite only recorded updates and never invent numbers.`,
    citations: [
      `Window: ${sinceWindow}`,
      `Verified updates: ${rows.length} (${counts.money} money & gifts, ${counts.programs} programs, ${counts.filings} filings)`,
      ...rows.slice(0, 5).map((r) => `${r.disciplineLabel}: ${r.title}`),
    ],
    autoStream: true,
  };
}
