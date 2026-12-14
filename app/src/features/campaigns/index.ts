export { default as CampaignsView } from './CampaignsView';

// Data Hook — public API for cross-feature consumers (e.g. overview)
export { useCampaigns } from './hooks/useCampaigns';

// Logic Hook
export { useCampaignsLogic } from './hooks/useCampaignsLogic';

// Reused by the Programs workspace, which carries Campaigns as a top-level group.
export { CAMPAIGN_TAB_GROUPS } from './CampaignsView';

export { CampaignsOverviewSection } from './components/CampaignsOverviewSection';
export { CampaignsTimelinePanel } from './components/CampaignsTimelinePanel';
export { CampaignsViewHeader } from './components/CampaignsViewHeader';
export { CampaignCard } from './components/CampaignCard';
export { CampaignBlueprintSheet } from './blueprint/CampaignBlueprintSheet';
export type { CampaignOrgUnderstanding } from './blueprint/campaignOrgContext';
export { default as CaseBuilder } from './CaseBuilder';
export { default as QuietPhaseDashboard } from './QuietPhaseDashboard';
