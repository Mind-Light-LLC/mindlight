/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT UNIFIED API — BARREL EXPORT TYPES
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This file types the barrel export so that:
 *   import { grantsApi } from '../../api';
 * gives you full IntelliSense and type-checking.
 */

// Re-export the core client types
export {
  ApiClient,
  api,
  ApiResponse,
  ApiListResponse,
  ResilientResponse,
  UploadResponse,
  Filters,
  ListOptions,
  GetOptions,
  UpdateOptions,
  UpsertOptions,
  DeleteOptions,
  QueryBuilder,
  ResilientOptions,
  FilterOperator,
  TableSchema,
  FieldSchema,
} from './client';

// Re-export all domain APIs with their types
export {
  // Domain API instances
  grantsApi,
  campaignsApi,
  teamApi,
  eventsApi,
  financialsApi,
  integrationsApi,
  intelligenceApi,
  toolkitApi,
  adminApi,
  emailApi,
  analyticsApi,
  track,
  dashboardApi,
  profileApi,
  storageApi,

  // Domain API interfaces (for extending/mocking)
  GrantsApi,
  DashboardApi,
  FinancialsApi,
  EventsApi,
  CampaignsApi,
  TeamApi,
  AdminApi,
  IntegrationsApi,
  IntelligenceApi,
  ToolkitApi,
  AnalyticsApi,
  EmailApi,
  ClientPortalApi,
  ProfileApi,
  StorageApi,

  // Table row types
  Nonprofit,
  Profile,
  Donation,
  Grant,
  GrantOpportunity,
  Event,
  EventRsvp,
  EventTicket,
  TeamMember,
  TeamInvitation,
  Campaign,
  Budget,
  FinancialTransaction,
  FoundationProfile,
  KnowledgeBaseEntry,
  BoilerplateEntry,

  // Composite types
  DashboardModuleData,
  ToolkitData,
  IntegrationStatuses,
  AdminStats,
} from './domains/index';

// Nonprofit standalone functions
export declare function listNonprofits(...args: any[]): Promise<any>;
export declare function listCuratedHomepageNonprofits(limit?: number): Promise<any>;
export declare function hasCachedNonprofits(): boolean;
export declare function getCachedNonprofits(): any[] | null;
export declare function getNonprofitById(id: string): Promise<any>;
export declare function updateNonprofit(id: string, data: any): Promise<any>;
export declare function fetchTotalNonprofitCount(): Promise<number>;
export declare function resolveNonprofitId(userId: string): Promise<string | null>;
export declare function getNonprofit(id: string): Promise<any>;
export declare function updateNonprofitWhere(filters: any, data: any): Promise<any>;
export declare function upsertNonprofit(data: any, onConflict?: any): Promise<any>;
export declare function queryNonprofits(builder: any): Promise<any>;
export declare function queryTeam(builder: any): Promise<any>;
export declare function listCustomFeatures(nonprofitId: string): Promise<any>;
export declare function managePrograms(params: any): Promise<any>;

// Unified namespace
export interface MindlightApi {
  grants: import('./domains/index').GrantsApi;
  campaigns: import('./domains/index').CampaignsApi;
  team: import('./domains/index').TeamApi;
  events: import('./domains/index').EventsApi;
  financials: import('./domains/index').FinancialsApi;
  integrations: import('./domains/index').IntegrationsApi;
  intelligence: import('./domains/index').IntelligenceApi;
  toolkit: import('./domains/index').ToolkitApi;
  admin: import('./domains/index').AdminApi;
  email: import('./domains/index').EmailApi;
  analytics: import('./domains/index').AnalyticsApi;
  nonprofits: any;
  dashboard: import('./domains/index').DashboardApi;
  profile: import('./domains/index').ProfileApi;
  storage: import('./domains/index').StorageApi;
  localization: any;
  functions: {
    invoke(name: string, body?: Record<string, any>): Promise<import('./client').ApiResponse>;
  };
}

export declare const mindlightApi: MindlightApi;
export default mindlightApi;
