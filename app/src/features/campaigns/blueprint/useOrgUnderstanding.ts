import React from 'react';
import { impactApi } from '@api';
import type { CampaignDraftPayload, CampaignMode, CampaignType } from './campaignDraftContract';
import {
  buildFundraisingLink,
  slugifyCampaignSegment,
  type CampaignOrgUnderstanding,
  type PastCampaignSummary,
} from './campaignOrgContext';

export interface OrgUnderstandingSeed {
  nonprofit?: Record<string, unknown> | null;
  campaigns?: Array<Record<string, unknown>>;
}

export interface UseOrgUnderstandingResult {
  understanding: CampaignOrgUnderstanding | null;
  loading: boolean;
  requestLiveDraft: (params: {
    mode: CampaignMode;
    campaignType: string;
    programId: string | null;
  }) => Promise<Partial<CampaignDraftPayload> | null>;
}

function toNum(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function buildImmediateUnderstanding(
  nonprofitId: string,
  seed?: OrgUnderstandingSeed,
): CampaignOrgUnderstanding {
  const org = seed?.nonprofit ?? {};
  const orgName =
    typeof org.name === 'string' && org.name.trim() ? org.name.trim() : 'Your Nonprofit';
  const orgSlug = slugifyCampaignSegment(orgName);
  const category =
    typeof org.category === 'string' && org.category.trim()
      ? org.category.trim()
      : 'Community nonprofit';
  const loc = [org.city, org.state]
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    .join(', ');
  const causeLabel = loc ? `${category} · ${loc}` : category;
  const mission =
    typeof org.mission_statement === 'string' && org.mission_statement.trim()
      ? org.mission_statement.trim()
      : typeof org.description === 'string' && org.description.trim()
        ? org.description.trim()
        : '';

  const rawCampaigns = seed?.campaigns ?? [];
  const goals = rawCampaigns.map((c) => toNum(c.goal)).filter((g) => g > 0);
  const defaultGoal =
    goals.length > 0 ? Math.round(goals.reduce((a, b) => a + b, 0) / goals.length) : 15000;
  const typicalAskRange =
    goals.length > 0
      ? `$${Math.max(1, Math.round(Math.min(...goals) / 1000))}k - $${Math.max(5, Math.round(Math.max(...goals) / 1000))}k`
      : '$10k - $25k';

  const pastCampaigns: PastCampaignSummary[] = rawCampaigns.slice(0, 3).map((c, idx) => {
    const name =
      typeof c.name === 'string' && c.name.trim() ? c.name.trim() : `Campaign ${idx + 1}`;
    const rawType = typeof c.campaign_type === 'string' ? c.campaign_type : 'program';
    return {
      id: String(c.id ?? `past-${idx}`),
      name,
      campaignType: rawType as CampaignType,
      campaignMode: 'fundraising',
      raised: toNum(c.raised),
      goal: toNum(c.goal) || defaultGoal,
      programId: typeof c.program_id === 'string' ? c.program_id : null,
      programName: null,
      impactStatement: typeof c.impact_statement === 'string' ? c.impact_statement : '',
      description: typeof c.description === 'string' ? c.description : '',
      startDate:
        typeof c.start_date === 'string'
          ? c.start_date.slice(0, 10)
          : new Date().toISOString().slice(0, 10),
      endDate:
        typeof c.end_date === 'string'
          ? c.end_date.slice(0, 10)
          : new Date().toISOString().slice(0, 10),
      fundraisingLink: buildFundraisingLink(orgSlug, name),
      phases: [],
    };
  });

  return {
    orgId: nonprofitId,
    orgName,
    orgSlug,
    causeLabel,
    teamSizeLabel: `${rawCampaigns.length} past ${rawCampaigns.length === 1 ? 'campaign' : 'campaigns'}`,
    typicalAskRange,
    defaultGoal,
    defaultMode: 'fundraising',
    recentConversations: [],
    seasonalPattern:
      pastCampaigns.length > 0
        ? `Previous campaign: ${pastCampaigns[0].name} ($${pastCampaigns[0].raised.toLocaleString('en-US')} raised).`
        : `Using ${orgName} profile (${typicalAskRange} typical ask).`,
    recommendedTypes: ['program', 'annual-fund', 'multi-year', 'equipment'],
    facets: [
      {
        id: 'identity',
        facet: 'identity',
        label: 'Identity',
        summary: mission ? mission.slice(0, 140) : `${orgName} (${causeLabel})`,
        source: 'nonprofits',
      },
      {
        id: 'funding',
        facet: 'funding',
        label: 'Funding pattern',
        summary:
          pastCampaigns.length > 0
            ? `${pastCampaigns.length} past campaigns · ${typicalAskRange}`
            : `Starting fresh · ${typicalAskRange}`,
        source: 'campaigns',
      },
    ],
    pastCampaigns,
  };
}

/**
 * Loads the nonprofit's live `CampaignOrgUnderstanding` snapshot when `enabled`.
 * Hydrates synchronously from workspace org/campaigns so Stage 1 renders
 * immediately, then enriches from `blueprint-draft` when available.
 */
export function useOrgUnderstanding(
  nonprofitId: string | null | undefined,
  enabled: boolean,
  seed?: OrgUnderstandingSeed,
): UseOrgUnderstandingResult {
  const immediate = React.useMemo(
    () => (enabled && nonprofitId ? buildImmediateUnderstanding(nonprofitId, seed) : null),
    [enabled, nonprofitId, seed],
  );
  const [liveUnderstanding, setLiveUnderstanding] = React.useState<CampaignOrgUnderstanding | null>(
    null,
  );
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!enabled || !nonprofitId) {
      setLiveUnderstanding(null);
      setLoading(false);
      return undefined;
    }
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const res = await impactApi.fetchOrgUnderstanding(nonprofitId);
        if (!active) return;
        if (res.ok && res.understanding) {
          setLiveUnderstanding(res.understanding as unknown as CampaignOrgUnderstanding);
        }
      } catch {
        // Fail-soft: keep immediate workspace-grounded understanding.
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [nonprofitId, enabled]);

  const requestLiveDraft = React.useCallback(
    async ({
      mode,
      campaignType,
      programId,
    }: {
      mode: CampaignMode;
      campaignType: string;
      programId: string | null;
    }): Promise<Partial<CampaignDraftPayload> | null> => {
      if (!enabled || !nonprofitId) return null;
      try {
        const res = await impactApi.requestBlueprintDraft({
          nonprofitId,
          mode,
          campaignType,
          programId,
        });
        if (res.ok && res.draft) {
          return res.draft as Partial<CampaignDraftPayload>;
        }
        return null;
      } catch {
        return null;
      }
    },
    [enabled, nonprofitId],
  );

  return { understanding: liveUnderstanding ?? immediate, loading, requestLiveDraft };
}
