// Unified namespace: the aggregate object over every domain API. Split out of
// index.ts (which re-exports it) so the barrel stays under the modularity cap;
// the public import surface is unchanged: import { mindlightApi } from '@/api'.
import { api } from './client';
import { grantsApi } from './domains/grants';
import { campaignsApi } from './domains/campaigns';
import { programsApi } from './domains/programs';
import { impactApi } from './domains/impact';
import { teamApi } from './domains/team';
import { eventsApi } from './domains/events';
import { volunteerOpportunitiesApi } from './domains/volunteerOpportunities';
import { financialsApi } from './domains/financials';
import { publicMapApi } from './domains/publicMap';
import { nonprofitLocationsApi } from './domains/nonprofitLocations';
import { programFormsApi } from './domains/programForms';
import { verificationPublicApi } from './domains/verificationPublic';
import { verificationSelfApi } from './domains/verificationSelf';
import { workspaceSetupApi } from './domains/workspaceSetup';
import { integrationsApi } from './domains/integrations';
import { intelligenceApi } from './domains/intelligence';
import { toolkitApi } from './domains/toolkit';
import { adminApi } from './domains/admin';
import { emailApi } from './domains/email';
import { analyticsApi } from './domains/analytics';
import { dashboardApi } from './domains/dashboard';
import { profileApi } from './domains/profile';
import { storageApi } from './domains/storage';
import nonprofitsApi from './domains/nonprofits';
import { teamAssignmentsApi } from './domains/teamAssignments';
import { philInsightsApi } from './domains/philInsights';
import { localizationApi } from './domains/localization';
import { socialApi } from './domains/social';
import { assistantActions } from './domains/assistantActions';
import { entityResolutionApi } from './domains/entityResolution';
import { verifiedDataApi } from './domains/verifiedData';
import { memoryExportApi } from './domains/memoryExport';
import { CanonicalActions, executeAction } from './domains/actions';
import { onboardingApi } from './domains/onboarding';
import { nonprofitEnrichmentApi } from './domains/nonprofitEnrichment';
import { nonprofitOfficersApi } from './domains/nonprofitOfficers';
import { contentAiApi } from './domains/contentAi';

export const mindlightApi = {
  grants: grantsApi,
  campaigns: campaignsApi,
  programs: programsApi,
  impact: impactApi,
  team: teamApi,
  events: eventsApi,
  volunteerOpportunities: volunteerOpportunitiesApi,
  financials: financialsApi,
  publicMap: publicMapApi,
  nonprofitLocations: nonprofitLocationsApi,
  programForms: programFormsApi,
  verificationPublic: verificationPublicApi,
  verificationSelf: verificationSelfApi,
  workspaceSetup: workspaceSetupApi,
  integrations: integrationsApi,
  intelligence: intelligenceApi,
  toolkit: toolkitApi,
  admin: adminApi,
  email: emailApi,
  analytics: analyticsApi,
  nonprofits: nonprofitsApi,
  dashboard: dashboardApi,
  profile: profileApi,
  storage: storageApi,
  teamAssignments: teamAssignmentsApi,
  philInsights: philInsightsApi,
  localization: localizationApi,
  social: socialApi,
  assistantActions: assistantActions,
  entityResolution: entityResolutionApi,
  verifiedData: verifiedDataApi,
  memoryExport: memoryExportApi,
  CanonicalActions,
  executeAction,
  onboarding: onboardingApi,
  nonprofitEnrichment: nonprofitEnrichmentApi,
  nonprofitOfficers: nonprofitOfficersApi,
  contentAi: contentAiApi,
  functions: {
    invoke: (name, body) => api.invoke(name, body),
  },
};
