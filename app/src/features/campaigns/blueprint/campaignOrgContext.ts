/**
 * Living Org Understanding contract for the Campaigns Blueprint sheet.
 *
 * PURE TS: no React, no @api, no browser globals.
 *
 * Models the constant state of understanding for a nonprofit (assembled in
 * production from verified org records, confirmed `phil_memory_entries`, and
 * workspace history) so the Campaigns creation sheet curates campaign types,
 * surfaces reusable past campaigns, and drafts relevant copy with provenance.
 */
import type {
  CampaignDraftPayload,
  CampaignMode,
  CampaignPhaseDraft,
  CampaignType,
} from './campaignDraftContract';

export interface OrgUnderstandingFacet {
  id: string;
  facet: 'identity' | 'programs' | 'funding' | 'working';
  label: string;
  summary: string;
  source: string;
}

export interface PastCampaignSummary {
  id: string;
  name: string;
  campaignType: CampaignType;
  campaignMode: CampaignMode;
  raised: number;
  goal: number;
  programId: string | null;
  programName: string | null;
  impactStatement: string;
  description: string;
  startDate: string;
  endDate: string;
  fundraisingLink: string | null;
  phases: CampaignPhaseDraft[];
}

export interface CampaignOrgUnderstanding {
  orgId: string;
  orgName: string;
  orgSlug: string;
  causeLabel: string;
  teamSizeLabel: string;
  typicalAskRange: string;
  defaultGoal: number;
  defaultMode: CampaignMode;
  /** Recent team conversation snippets from Phil working memory (last 14 days). */
  recentConversations: Array<{ when: string; summary: string }>;
  /** Same-season campaign pattern observed around this time of year. */
  seasonalPattern: string;
  /** Top campaign types ordered by relevance for this specific nonprofit. */
  recommendedTypes: CampaignType[];
  facets: OrgUnderstandingFacet[];
  pastCampaigns: PastCampaignSummary[];
}

export interface CampaignDraftIntent {
  mode: CampaignMode;
  campaignType: string;
  programId: string | null;
  programName: string | null;
}

export function slugifyCampaignSegment(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return cleaned || 'campaign';
}

export function buildFundraisingLink(orgSlug: string, campaignName: string): string {
  return `https://mindlight.studio/give/${slugifyCampaignSegment(orgSlug)}/${slugifyCampaignSegment(campaignName)}`;
}

function bumpIsoDateOneYear(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const nextYear = Number.parseInt(match[1], 10) + 1;
  return `${nextYear}-${match[2]}-${match[3]}`;
}

function bumpTitleYear(name: string): string {
  if (/\b2025\b/.test(name)) return name.replace(/\b2025\b/, '2026');
  if (/\b2026\b/.test(name)) return name.replace(/\b2026\b/, '2027');
  return `${name} (2026)`;
}

/**
 * Seed a fresh draft from a past campaign the nonprofit already ran.
 * Rolls dates forward one year, clears raised totals, and sets provenance.
 */
export function seedDraftFromPastCampaign(
  past: PastCampaignSummary,
  org: CampaignOrgUnderstanding,
): Partial<CampaignDraftPayload> {
  const nextName = bumpTitleYear(past.name);
  const includesFundraising = past.campaignMode !== 'goal';
  return {
    id: null,
    name: nextName,
    campaignType: past.campaignType,
    campaignMode: past.campaignMode,
    programId: past.programId,
    impactStatement: past.impactStatement,
    description: `${past.description} Reusing structure from ${past.name} ($${past.raised.toLocaleString('en-US')} raised).`,
    goal: past.goal,
    startDate: bumpIsoDateOneYear(past.startDate),
    endDate: bumpIsoDateOneYear(past.endDate),
    status: 'planning',
    fundraisingLink: includesFundraising ? buildFundraisingLink(org.orgSlug, nextName) : null,
    phases: past.phases.map((p, idx) => ({ ...p, id: `phase-${idx + 1}` })),
    draftProvenance: `Seeded from ${past.name} + ${org.orgName} org memory`,
  };
}

/**
 * Build a strictly org-grounded fallback draft from the nonprofit's real
 * profile, mission facet, and selected program (used only if the live
 * `blueprint-draft` Edge Function is unavailable). Never invents another
 * organization's programs, funders, or statistics.
 */
export function draftCampaignFromUnderstanding(
  org: CampaignOrgUnderstanding,
  intent: CampaignDraftIntent,
): Partial<CampaignDraftPayload> {
  const identityFacet = org.facets.find((f) => f.facet === 'identity')?.summary?.trim() || '';
  const focusLabel = intent.programName?.trim() || org.orgName;
  const includesFundraising = intent.mode !== 'goal';
  const includesPhases = intent.mode !== 'fundraising';
  const year = new Date().getFullYear();
  const quarter = Math.floor(new Date().getMonth() / 3) + 1;

  const missionSentence = identityFacet
    ? identityFacet.endsWith('.')
      ? identityFacet
      : `${identityFacet}.`
    : `${org.orgName} serves our community through ${org.causeLabel}.`;

  let name = '';
  let impactStatement = '';
  let description = '';
  let phases: CampaignPhaseDraft[] = [];

  if (intent.mode === 'initiative') {
    name = `${year} ${focusLabel} Multi-Stage Initiative`;
    impactStatement = `${missionSentence} Every gift advances the next stage of ${focusLabel} for the families and neighbors we serve.`;
    description = `Multi-stage initiative for ${org.orgName} (${org.causeLabel}). Update the starter stages below with your team's concrete milestones before launching.`;
    phases = [
      {
        id: 'phase-1',
        title: `Phase 1: Scope & readiness for ${focusLabel}`,
        summary: 'Confirm operational targets, partners, and resource budget.',
      },
      {
        id: 'phase-2',
        title: 'Phase 2: Funding & rollout',
        summary: 'Share the campaign giving link and kick off program delivery.',
      },
      {
        id: 'phase-3',
        title: 'Phase 3: Measure outcomes & report back',
        summary: 'Share verified results with supporters and board.',
      },
    ];
  } else if (intent.mode === 'goal') {
    name = `${focusLabel} Q${quarter} ${year} Goal`;
    impactStatement = `${missionSentence} Track concrete delivery milestones for ${focusLabel} across Q${quarter} ${year}.`;
    description = `Internal program goal for ${org.orgName}. No public giving link is attached unless your team decides to open fundraising later.`;
    phases = [
      {
        id: 'phase-1',
        title: 'Phase 1: Confirm target & owners',
        summary: `Align ${org.orgName} team on the core outcome for ${focusLabel}.`,
      },
      {
        id: 'phase-2',
        title: 'Phase 2: Deliver & track progress',
        summary: 'Log weekly progress and update stakeholders at quarter close.',
      },
    ];
  } else {
    name = `${year} ${focusLabel} Community Appeal`;
    impactStatement = `${missionSentence} Your gift directly supports ${focusLabel} and the community we serve.`;
    description = `Fundraising campaign for ${org.orgName} (${org.typicalAskRange} typical ask). Review the donor-facing impact line and giving link before sharing.`;
  }

  return {
    name,
    campaignType: intent.campaignType,
    campaignMode: intent.mode,
    programId: intent.programId,
    impactStatement,
    description,
    goal: org.defaultGoal,
    startDate: `${year}-10-01`,
    endDate: `${year}-12-31`,
    fundraisingLink: includesFundraising ? buildFundraisingLink(org.orgSlug, name) : null,
    phases: includesPhases ? phases : [],
    draftProvenance: `Drafted from ${org.orgName} verified org profile (${focusLabel})`,
  };
}
