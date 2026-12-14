import { campaignsApi } from '../../campaigns';
import { formatEmptyState } from '../../assistantActionGuidance';
import type { AssistantActionHandler } from '../../assistantActionsTypes';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edit = () => import('./campaignEdits/campaignEditHandlers');

/** A handler that loads the campaign edit module on first use. */
function lazyEdit(name: string): AssistantActionHandler {
  return async (payload, nonprofitId) =>
    (await edit()).campaignEditHandlers[name](payload, nonprofitId);
}

export const campaignHandlers: Record<string, AssistantActionHandler> = {
  // Phil-staged edits (update, archive, need add and edit). Each runs only on the
  // approved path and is tenant-scoped; see campaignEdits/campaignEditHandlers.ts.
  'campaign-update': lazyEdit('campaign-update'),
  'campaign-archive': lazyEdit('campaign-archive'),
  'campaign-need-add': lazyEdit('campaign-need-add'),
  'campaign-need-update': lazyEdit('campaign-need-update'),

  'campaign-create': async (payload, nonprofitId) => {
    const name = payload.name || 'Untitled Campaign';
    const goalRaw = payload.goal;
    const goal =
      typeof goalRaw === 'number'
        ? goalRaw
        : Number(String(goalRaw ?? '').replace(/[$,]/g, '')) || 0;
    const targetAudienceRaw =
      typeof payload.targetAudience === 'string'
        ? payload.targetAudience.trim()
        : typeof payload.target_audience === 'string'
          ? payload.target_audience.trim()
          : '';
    const campaignData = {
      nonprofit_id: nonprofitId,
      name,
      campaign_type: payload.campaignType || payload.type || 'annual-fund',
      goal,
      status: 'draft',
      start_date: payload.startDate || payload.start_date || null,
      end_date: payload.endDate || payload.end_date || null,
      ...(targetAudienceRaw ? { target_audience: targetAudienceRaw } : {}),
    };
    const result = await campaignsApi.create(campaignData);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not create campaign: ${result.error.message}`
        : `Campaign **"${name}"** created with a **$${goal.toLocaleString()}** goal.`,
    };
  },

  'campaign-list': async (_payload, nonprofitId) => {
    const result = await campaignsApi.listOrdered(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return { success: false, data: [], message: 'Could not retrieve campaigns.' };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('campaigns'), isEmpty: true };
    }
    const summary = items
      .slice(0, 5)
      .map((c) => {
        const g = c.goal ?? c.goal_amount ?? 0;
        const statusLabel = c.status === 'planning' ? 'draft' : c.status || 'draft';
        return `- **${c.name || 'Untitled'}** (${statusLabel}): $${Number(g).toLocaleString()} goal`;
      })
      .join('\n');
    return {
      success: true,
      data: items,
      message: `**${items.length}** campaigns:\n${summary}`,
    };
  },

  'campaign-progress': async (_payload, nonprofitId) => {
    const [campaigns, donations] = await Promise.all([
      campaignsApi.listOrdered(nonprofitId),
      campaignsApi.fetchDonations(nonprofitId),
    ]);
    if (campaigns.error) {
      return { success: false, data: null, message: 'Could not retrieve campaign progress.' };
    }
    const allCampaigns = campaigns.data || [];
    if (allCampaigns.length === 0) {
      return { success: true, data: null, message: formatEmptyState('campaigns'), isEmpty: true };
    }
    const active = allCampaigns.filter((c) => c.status === 'active');
    const totalDonated = (donations.data || []).reduce((sum, d) => sum + (d.amount || 0), 0);
    if (active.length === 0) {
      return {
        success: true,
        data: { activeCampaigns: 0, totalDonated },
        message: `You have **${allCampaigns.length}** campaigns, but none are currently active.\n\n**To activate a campaign:**\n1. Go to the Campaigns tab\n2. Select a campaign and set its status to "Active"\n3. Set start and end dates`,
      };
    }
    return {
      success: true,
      data: { activeCampaigns: active.length, totalDonated },
      message: `**${active.length}** active campaign${active.length > 1 ? 's' : ''}. **$${totalDonated.toLocaleString()}** raised total.`,
    };
  },
};
