/**
 * Pure state models, CSV export builders, Gift Pyramid calculators, prospect stage transitions,
 * and checklist milestone helpers for the five Campaigns card workbenches. No em dashes.
 */
import { DEFAULT_PHASES } from '../../timeline/phaseData';
import { commitmentsFor, type CampaignsPageData } from '../data/campaignsPageData';
import { percentOf } from '../cards/faceModel';

export type CampaignWorkbenchStatus = 'active' | 'quiet_phase' | 'completed';

export const CAMPAIGN_STATUS_OPTIONS: ReadonlyArray<{
  value: CampaignWorkbenchStatus;
  label: 'Active' | 'Quiet Phase' | 'Completed';
}> = [
  { value: 'active', label: 'Active' },
  { value: 'quiet_phase', label: 'Quiet Phase' },
  { value: 'completed', label: 'Completed' },
];

export function uiStatusFromCampaign(status: string | null | undefined): CampaignWorkbenchStatus {
  const normalized = (status ?? '').trim().toLowerCase();
  if (normalized === 'completed') return 'completed';
  if (normalized === 'active') return 'active';
  return 'quiet_phase';
}

export function dbStatusFromUi(status: CampaignWorkbenchStatus): 'active' | 'draft' | 'completed' {
  if (status === 'active') return 'active';
  if (status === 'completed') return 'completed';
  return 'draft';
}

export function labelForWorkbenchStatus(status: CampaignWorkbenchStatus): string {
  const match = CAMPAIGN_STATUS_OPTIONS.find((opt) => opt.value === status);
  return match ? match.label : 'Quiet Phase';
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  const text = raw === null || raw === undefined ? '' : String(raw);
  const safeFormula = /^[=+\-@]/.test(text) ? `'${text}` : text;
  if (/[",\n\r]/.test(safeFormula)) {
    return `"${safeFormula.replace(/"/g, '""')}"`;
  }
  return safeFormula;
}

export function buildCampaignProgressCsv(
  data: Pick<CampaignsPageData, 'campaigns' | 'giftTotals' | 'pledges' | 'reads'>,
): string {
  const header = [
    'Campaign ID',
    'Campaign Name',
    'Status',
    'Goal USD',
    'Gifts Received USD',
    'Gifts Count',
    'Open Pledges USD',
    'Pledges Paid USD',
    'Open Pledges Count',
    'Combined Raised USD',
    'Percent of Goal',
  ];

  const rows = data.campaigns.map((campaign) => {
    const gifts =
      data.reads.giftTotals.state === 'ready' ? data.giftTotals[campaign.id] : undefined;
    const pledgesReady = data.reads.pledges.state === 'ready';
    const commitments = commitmentsFor(data.pledges, campaign.name);
    const receivedVal = gifts ? Math.round(gifts.received) : null;
    const giftsCount = gifts ? gifts.gifts : null;
    const promisedVal = pledgesReady ? Math.round(commitments.promised) : null;
    const paidVal = pledgesReady ? Math.round(commitments.paid) : null;
    const pledgesCount = pledgesReady ? commitments.amounts.length : null;
    const combined =
      receivedVal !== null && promisedVal !== null ? receivedVal + promisedVal : null;
    const pct = combined !== null ? percentOf(combined, campaign.goal) : null;

    return [
      campaign.id,
      campaign.name,
      labelForWorkbenchStatus(uiStatusFromCampaign(campaign.status)),
      campaign.goal !== null ? Math.round(campaign.goal) : '',
      receivedVal ?? 'unavailable',
      giftsCount ?? 'unavailable',
      promisedVal ?? 'unavailable',
      paidVal ?? 'unavailable',
      pledgesCount ?? 'unavailable',
      combined ?? 'unavailable',
      pct !== null ? `${pct}%` : '',
    ].map(escapeCsvCell);
  });

  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function slugifyCampaignFilename(name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${clean || 'campaign'}-progress.csv`;
}

export function downloadCampaignProgressCsv(csv: string, filename: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  if (typeof URL.createObjectURL !== 'function') return false;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  if (typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(objectUrl);
  }
  return true;
}

export type GiftPyramidTierKey = 'anchor' | 'major' | 'leadership' | 'community';

export interface GiftPyramidTierSummary {
  key: GiftPyramidTierKey;
  label: string;
  minGift: number;
  targetGifts: number;
  securedCount: number;
  securedAmount: number;
  targetSubtotal: number;
}

export function buildGiftPyramidTiers(
  goal: number | null,
  pledgeAmounts: readonly number[],
): GiftPyramidTierSummary[] {
  const safeGoal = goal && goal > 0 ? Math.round(goal) : 100_000;
  const anchorMin = Math.max(1_000, Math.round(safeGoal * 0.2));
  const majorMin = Math.max(500, Math.round(safeGoal * 0.1));
  const leadershipMin = Math.max(250, Math.round(safeGoal * 0.05));
  const communityMin = Math.max(50, Math.round(safeGoal * 0.01));

  const specs: Array<{
    key: GiftPyramidTierKey;
    label: string;
    minGift: number;
    maxExclusive: number;
    targetGifts: number;
  }> = [
    {
      key: 'anchor',
      label: 'Anchor Lead Gift (20%+)',
      minGift: anchorMin,
      maxExclusive: Number.POSITIVE_INFINITY,
      targetGifts: 1,
    },
    {
      key: 'major',
      label: 'Major Gifts (10%)',
      minGift: majorMin,
      maxExclusive: anchorMin,
      targetGifts: 3,
    },
    {
      key: 'leadership',
      label: 'Leadership Gifts (5%)',
      minGift: leadershipMin,
      maxExclusive: majorMin,
      targetGifts: 6,
    },
    {
      key: 'community',
      label: 'Community Gifts (<5%)',
      minGift: communityMin,
      maxExclusive: leadershipMin,
      targetGifts: 20,
    },
  ];

  return specs.map((spec) => {
    const matching = pledgeAmounts.filter(
      (amt) =>
        amt > 0 &&
        (spec.key === 'community'
          ? amt < spec.maxExclusive
          : amt >= spec.minGift && amt < spec.maxExclusive),
    );
    return {
      key: spec.key,
      label: spec.label,
      minGift: spec.minGift,
      targetGifts: spec.targetGifts,
      securedCount: matching.length,
      securedAmount: matching.reduce((sum, amt) => sum + amt, 0),
      targetSubtotal: spec.minGift * spec.targetGifts,
    };
  });
}

export type QuietPhaseProspectStage = 'Identified' | 'Cultivating' | 'Ask Scheduled' | 'Committed';

export const PROSPECT_STAGES: readonly QuietPhaseProspectStage[] = [
  'Identified',
  'Cultivating',
  'Ask Scheduled',
  'Committed',
];

export interface QuietPhaseProspect {
  id: string;
  name: string;
  email: string;
  askAmount: number;
  stage: QuietPhaseProspectStage;
}

export function nextProspectStage(
  current: QuietPhaseProspectStage,
): QuietPhaseProspectStage | null {
  const index = PROSPECT_STAGES.indexOf(current);
  if (index < 0 || index >= PROSPECT_STAGES.length - 1) return null;
  return PROSPECT_STAGES[index + 1] ?? null;
}

export function readStoredProspects(
  rawRecord: Record<string, unknown> | null,
): QuietPhaseProspect[] {
  const ctx = rawRecord?.creation_context;
  if (typeof ctx !== 'object' || ctx === null) return [];
  const rawList = (ctx as Record<string, unknown>).quiet_phase_prospects;
  if (!Array.isArray(rawList)) return [];
  return rawList
    .map((entry, idx): QuietPhaseProspect | null => {
      if (typeof entry !== 'object' || entry === null) return null;
      const rec = entry as Record<string, unknown>;
      const name = typeof rec.name === 'string' ? rec.name.trim() : '';
      if (!name) return null;
      const rawStage = typeof rec.stage === 'string' ? rec.stage : 'Identified';
      const stage = (PROSPECT_STAGES as readonly string[]).includes(rawStage)
        ? (rawStage as QuietPhaseProspectStage)
        : 'Identified';
      const askAmount = Math.max(0, Number(rec.askAmount ?? 0) || 0);
      return {
        id: typeof rec.id === 'string' && rec.id ? rec.id : `prospect-${idx + 1}`,
        name,
        email: typeof rec.email === 'string' ? rec.email.trim() : '',
        askAmount,
        stage,
      };
    })
    .filter((row): row is QuietPhaseProspect => row !== null);
}

export interface CampaignMilestoneItem {
  id: string;
  title: string;
  phaseName: string;
  dueDate: string;
  completed: boolean;
}

export function seedCampaignMilestones(
  rawRecord: Record<string, unknown> | null,
): CampaignMilestoneItem[] {
  const rawChecklist = rawRecord?.checklist;
  if (Array.isArray(rawChecklist) && rawChecklist.length > 0) {
    const parsed = rawChecklist
      .map((entry, idx): CampaignMilestoneItem | null => {
        if (typeof entry !== 'object' || entry === null) return null;
        const rec = entry as Record<string, unknown>;
        const title =
          typeof rec.title === 'string' && rec.title.trim()
            ? rec.title.trim()
            : typeof rec.label === 'string' && rec.label.trim()
              ? rec.label.trim()
              : '';
        if (!title) return null;
        return {
          id: typeof rec.id === 'string' && rec.id ? rec.id : `ms-${idx + 1}`,
          title,
          phaseName:
            typeof rec.phaseName === 'string' && rec.phaseName.trim()
              ? rec.phaseName.trim()
              : 'Quiet Phase',
          dueDate: typeof rec.dueDate === 'string' ? rec.dueDate : '',
          completed: Boolean(rec.completed),
        };
      })
      .filter((row): row is CampaignMilestoneItem => row !== null);
    if (parsed.length > 0) return parsed;
  }

  const criticalSeeds: CampaignMilestoneItem[] = [];
  for (const phase of DEFAULT_PHASES) {
    const firstCritical = phase.tasks.find((t) => Boolean((t as { critical?: boolean }).critical));
    if (firstCritical) {
      criticalSeeds.push({
        id: `seed-${phase.id}-${firstCritical.id}`,
        title: firstCritical.label,
        phaseName: phase.name,
        dueDate: '',
        completed: Boolean(firstCritical.completed),
      });
    }
  }
  return criticalSeeds.slice(0, 5);
}

export function milestoneProgressPercent(items: readonly CampaignMilestoneItem[]): number {
  if (items.length === 0) return 0;
  const done = items.filter((item) => item.completed).length;
  return Math.round((done / items.length) * 100);
}
