/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MIND LIGHT API — DOMAIN TYPE DEFINITIONS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Type declarations for all 14 domain API modules.
 * Provides IntelliSense, autocomplete, and type-checking across the codebase.
 */

import {
  ApiResponse,
  ApiListResponse,
  QueryBuilder,
  Filters,
  ListOptions,
  UpsertOptions,
} from '@api/client';
import type { EventTicketOrder, EventTicketSeat } from '@/types/ticketing';
import type { PhilTextTurnParams, PhilTextTurnResult } from './intelligence/philTextTurn';
import type { ConnectorStatusEntry, ConnectorWriteParams } from './integrations';

// ═══════════════════════════════════════════════════════════════════════════
// TABLE ROW TYPES (Supabase schema)
// ═══════════════════════════════════════════════════════════════════════════

export interface Nonprofit {
  id: string;
  name: string;
  mission?: string;
  logo_url?: string;
  cover_url?: string;
  website?: string;
  ein?: string;
  status?: string;
  plan_type?: 'free' | 'pro' | 'enterprise' | null;
  location?: { city?: string; state?: string; lat?: number; lng?: number };
  focus_areas?: string[];
  quality_tier?: string;
  rating?: number;
  stripe_account_id?: string;
  charges_enabled?: boolean;
  social_accounts?: Record<string, unknown>;
  is_hidden?: boolean;
  owner_id?: string;
  default_locale?: string;
  supported_locales?: string[];
  latitude?: number;
  longitude?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Profile {
  id: string;
  full_name?: string;
  avatar_url?: string;
  email?: string;
  phone?: string;
  nonprofit_id?: string;
  role?: string;
  preferred_locale?: string;
  fallback_locales?: string[];
  bio?: string;
  pronouns?: string;
  job_title?: string;
  department?: string;
  location?: string;
  birth_date?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  created_at?: string;
}

export interface Donation {
  id: string;
  nonprofit_id: string;
  profile_id?: string;
  amount: number;
  status: 'completed' | 'pending' | 'refunded' | 'failed';
  payment_method?: string;
  stripe_payment_id?: string;
  campaign_id?: string;
  created_at?: string;
}

export interface Grant {
  id: string;
  nonprofit_id: string;
  funder_name: string;
  amount_requested: number;
  amount_awarded?: number;
  status?: string;
  due_date?: string;
  created_at?: string;
}

export interface GrantOpportunity {
  id: string;
  title?: string;
  funder_name?: string;
  amount_min?: number;
  amount_max?: number;
  deadline?: string;
  source?: string;
  posted_date?: string;
  created_at?: string;
}

export interface Event {
  id: string;
  nonprofit_id: string;
  title: string;
  event_date?: string;
  location?: string;
  description?: string;
  image_url?: string;
  gallery_images?: string[];
  status?: string;
  created_at?: string;
}

export interface EventRsvp {
  id: string;
  event_id: string;
  profile_id: string;
  status: string;
  metadata?: Record<string, unknown>;
  created_at?: string;
  profiles?: Profile;
}

export type EventTicket = EventTicketSeat;

export interface TeamMember {
  id: string;
  nonprofit_id: string;
  profile_id: string;
  role?: string;
  full_name?: string;
  profiles?: Profile;
  created_at?: string;
  reports_to_team_member_id?: string | null;
}

export interface TeamInvitation {
  id: string;
  nonprofit_id: string;
  email: string;
  role?: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at?: string;
}

export interface Campaign {
  id: string;
  nonprofit_id: string;
  name?: string;
  goal_amount?: number;
  raised_amount?: number;
  program_id?: string | null;
  status?: string;
  created_at?: string;
}

export interface Budget {
  id: string;
  nonprofit_id: string;
  status: string;
  total_amount?: number;
  created_at?: string;
}

export interface FinancialTransaction {
  id: string;
  nonprofit_id: string;
  amount: number;
  transaction_date?: string;
  category?: string;
  description?: string;
}

export interface FoundationProfile {
  id: string;
  name?: string;
  ein?: string;
  total_giving?: number;
  focus_areas?: string[];
}

export interface KnowledgeBaseEntry {
  id: string;
  nonprofit_id: string;
  content?: string;
  created_at?: string;
}

export interface BoilerplateEntry {
  id: string;
  nonprofit_id: string;
  content?: string;
  created_at?: string;
}

export interface TranslationJob {
  id: string;
  nonprofit_id?: string | null;
  entity_type: string;
  entity_id?: string | null;
  source_locale: string;
  target_locale: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  payload?: Record<string, unknown>;
  translated_payload?: Record<string, unknown> | null;
  requested_by?: string | null;
  error_message?: string | null;
  created_at?: string;
  updated_at?: string;
  completed_at?: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// DASHBOARD ORCHESTRATION TYPES
// ═══════════════════════════════════════════════════════════════════════════

export interface TeamPeerLinkRow {
  id: string;
  nonprofit_id: string;
  source_team_member_id: string;
  target_team_member_id: string;
  link_kind: string;
  focus_domains: string[];
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DashboardModuleData {
  events: Event[];
  team: TeamMember[];
  /** Collaboration / handoff graph edges between nonprofit_team rows (Phil + Org map). */
  teamPeerLinks: TeamPeerLinkRow[];
  invitations: TeamInvitation[];
  donations: Donation[];
  toolkitData: ToolkitData;
  tickets: EventTicket[];
  rsvps: EventRsvp[];
}

export interface ToolkitData {
  social: any[];
  media: any[];
  strategy: any[];
  board: any[];
  grants: Grant[];
  outputs: any[];
  volunteers: any[];
}

export interface IntegrationStatuses {
  plaid: { connected: boolean; details?: any | null };
  quickbooks: { connected: boolean; details?: any | null };
  stripe: { connected: boolean; chargesEnabled: boolean };
  salesforce: { connected: boolean; details: any | null };
  littleGreenLight: { connected: boolean; details: any | null };
  social: { connected: boolean; count: number; platforms: string[] };
  connectorMeta?: Record<string, unknown>;
  connections?: any[];
}

export interface AdminStats {
  userCount: number;
  pendingClaims: number;
  featureRequests: any[];
}

export interface LocalizationApi {
  getProfileLocalization(profileId: string): Promise<ApiResponse<Profile>>;
  updateProfileLocalization(
    profileId: string,
    settings?: {
      preferredLocale?: string;
      fallbackLocales?: string[];
    },
  ): Promise<ApiResponse<Profile>>;
  getNonprofitLocalization(nonprofitId: string): Promise<ApiResponse<Nonprofit>>;
  updateNonprofitLocalization(
    nonprofitId: string,
    settings?: {
      defaultLocale?: string;
      supportedLocales?: string[];
    },
  ): Promise<ApiResponse<Nonprofit>>;
  listTranslationJobs(
    filters?: Filters,
    options?: ListOptions,
  ): Promise<ApiListResponse<TranslationJob>>;
  requestTranslationJob(params: {
    nonprofitId?: string | null;
    entityType: string;
    entityId?: string | null;
    sourceLocale?: string;
    targetLocale: string;
    payload?: Record<string, unknown>;
  }): Promise<ApiResponse<string>>;
  cancelTranslationJob(
    jobId: string,
    errorMessage?: string | null,
  ): Promise<ApiResponse<TranslationJob>>;
}

// ═══════════════════════════════════════════════════════════════════════════
// DOMAIN API INTERFACES
// ═══════════════════════════════════════════════════════════════════════════

// ── Grants ────────────────────────────────────────────────────────────

export interface GrantsApi {
  list(nonprofitId: string): Promise<ApiListResponse<Grant>>;
  get(id: string): Promise<ApiResponse<Grant>>;
  update(id: string, data: Partial<Grant>): Promise<ApiResponse<Grant>>;
  create(data: Partial<Grant>): Promise<ApiResponse<Grant>>;
  delete(id: string): Promise<{ error: Error | null }>;

  generateProposal(params: {
    nonprofitId: string;
    grantId?: string;
    [key: string]: any;
  }): Promise<ApiResponse>;
  createOpportunity(data: Partial<GrantOpportunity>): Promise<ApiResponse<GrantOpportunity>>;

  // Knowledge Base
  listKnowledgeBase(nonprofitId: string): Promise<ApiListResponse<KnowledgeBaseEntry>>;
  createKnowledgeBase(data: Partial<KnowledgeBaseEntry>): Promise<ApiResponse<KnowledgeBaseEntry>>;
  deleteKnowledgeBase(id: string): Promise<{ error: Error | null }>;

  searchGrantKnowledge(params: {
    nonprofitId: string;
    query: string;
    matchCount?: number;
    matchThreshold?: number;
  }): Promise<ApiResponse>;

  analyzeNofoEligibility(params: {
    nonprofitId: string;
    guidelineText?: string;
    pdfUrl?: string;
  }): Promise<ApiResponse>;

  // Boilerplate
  listBoilerplate(nonprofitId: string): Promise<ApiListResponse<BoilerplateEntry>>;
  createBoilerplate(data: Partial<BoilerplateEntry>): Promise<ApiResponse<BoilerplateEntry>>;
  updateBoilerplate(
    id: string,
    data: Partial<BoilerplateEntry>,
  ): Promise<ApiResponse<BoilerplateEntry>>;
  deleteBoilerplate(id: string): Promise<{ error: Error | null }>;

  // Applications
  listApplications(nonprofitId: string): Promise<ApiListResponse>;
  upsertApplication(
    data: Record<string, unknown>,
    onConflict?: UpsertOptions,
  ): Promise<ApiResponse>;

  // Grant Profiles
  getGrantProfile(id: string): Promise<ApiResponse>;

  // Feedback
  logFeedback(data: Record<string, unknown>): Promise<{ error: Error | null }>;

  // Query passthroughs
  queryOpportunities<T = GrantOpportunity>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryNonprofitGrants<T = Grant>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryApplications<T = any>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryGoals<T = any>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryFoundations<T = FoundationProfile>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryOutputs<T = any>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
}

export declare const grantsApi: GrantsApi;

// ── Dashboard (pure orchestration) ────────────────────────────────────

export interface DashboardApi {
  // Orchestration
  resolveNonprofitId(userId: string): Promise<string | null>;
  fetchAllModuleData(nonprofitId: string): Promise<DashboardModuleData>;

  // ── Backward-compatible re-exports (prefer direct imports) ─────
  /** @deprecated Import from nonprofits domain instead */
  getNonprofit(id: string): Promise<ApiResponse<Nonprofit>>;
  /** @deprecated Import from nonprofits domain instead */
  updateNonprofit(id: string, data: Partial<Nonprofit>): Promise<ApiResponse<Nonprofit>>;
  /** @deprecated Import from nonprofits domain instead */
  queryNonprofits<T = Nonprofit>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  /** @deprecated Import from nonprofits domain instead */
  queryTeam<T = TeamMember>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  /** @deprecated Import from profile domain instead */
  getProfile(userId: string, options?: { select?: string }): Promise<ApiResponse<Profile>>;
  /** @deprecated Import from profile domain instead */
  queryProfiles<T = Profile>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  /** @deprecated Import from profile domain instead */
  listProfiles(filters?: Filters, options?: ListOptions): Promise<ApiListResponse<Profile>>;
}

export declare const dashboardApi: DashboardApi;

// ── Profile ───────────────────────────────────────────────────────────

export interface ProfileApi {
  getProfile(id: string, options?: { select?: string }): Promise<ApiResponse<Profile>>;
  updateProfile(id: string, data: Partial<Profile>): Promise<ApiResponse<Profile>>;
  queryProfiles<T = Profile>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  listProfiles(filters?: Filters, options?: ListOptions): Promise<ApiListResponse<Profile>>;
  uploadAvatar(
    fileName: string,
    file: Blob | File,
  ): Promise<{ url: string | null; error: Error | null }>;
}

export declare const profileApi: ProfileApi;

// ── Storage ───────────────────────────────────────────────────────────

export interface StorageApi {
  uploadAsset(
    path: string,
    file: Blob | File,
    options?: { contentType?: string },
  ): Promise<{ url: string | null; error: Error | null }>;
  uploadAvatar(
    fileName: string,
    file: Blob | File,
  ): Promise<{ url: string | null; error: Error | null }>;
  upload(
    bucket: string,
    path: string,
    file: Blob | File,
    options?: { contentType?: string },
  ): Promise<{ url: string | null; error: Error | null }>;
}

export declare const storageApi: StorageApi;

// ── Financials ────────────────────────────────────────────────────────

export interface FinancialsApi {
  // Donations
  listDonations(nonprofitId: string): Promise<ApiListResponse<Donation>>;
  listDonorDonations(profileId: string): Promise<ApiListResponse<Donation>>;
  listDonorTickets(buyerId: string): Promise<ApiListResponse<EventTicketOrder>>;
  listDonorRsvps(profileId: string): Promise<ApiListResponse<EventRsvp>>;
  listAllDonations(nonprofitId: string): Promise<ApiListResponse<Donation>>;
  createDonations(data: Partial<Donation>): Promise<ApiResponse<Donation>>;
  updateDonation(id: string, data: Partial<Donation>): Promise<ApiResponse<Donation>>;

  // Payment
  createPaymentIntent(params: {
    amount: number;
    nonprofitId: string;
    [key: string]: any;
  }): Promise<ApiResponse>;
  processSettlement(params: Record<string, unknown>): Promise<ApiResponse>;

  // Stripe
  getPaymentMethods(customerId: string): Promise<ApiResponse>;
  createDonorSetupSession(params: Record<string, unknown>): Promise<ApiResponse>;
  createDonorPortalSession(params: Record<string, unknown>): Promise<ApiResponse>;
  createSubscriptionCheckout(params: Record<string, unknown>): Promise<ApiResponse>;
  createStripeConnectAccount(params: {
    nonprofitId: string;
    returnUrl: string;
  }): Promise<ApiResponse>;

  // Plaid
  plaidCreateLinkToken(params: Record<string, unknown>): Promise<ApiResponse>;
  plaidExchangeToken(params: Record<string, unknown>): Promise<ApiResponse>;
  plaidGetAccounts(params: Record<string, unknown>): Promise<ApiResponse>;
  listPlaidConnections(nonprofitId: string): Promise<ApiListResponse>;
  listPlaidAccounts(nonprofitId: string): Promise<ApiListResponse>;
  plaidSyncTransactions(params: Record<string, unknown>): Promise<ApiResponse>;

  // Tax
  listTaxReceipts(filters?: Filters, options?: ListOptions): Promise<ApiListResponse>;
  listTaxSummaries(filters?: Filters, options?: ListOptions): Promise<ApiListResponse>;
  updateTaxReceipt(id: string, data: Record<string, unknown>): Promise<ApiResponse>;

  // Pro Trial
  activateProTrial(params: { nonprofitId: string }): Promise<ApiResponse>;

  // Budgets
  getActiveBudget(nonprofitId: string): Promise<ApiListResponse<Budget>>;
  listBudgets(filters?: Filters, options?: ListOptions): Promise<ApiListResponse<Budget>>;

  // Transactions
  listTransactions(nonprofitId: string): Promise<ApiListResponse<FinancialTransaction>>;
  listTransactionsFiltered(
    filters?: Filters,
    options?: ListOptions,
  ): Promise<ApiListResponse<FinancialTransaction>>;

  // Funds
  listFunds(nonprofitId: string): Promise<ApiListResponse>;
  listFundClassBalances(nonprofitId: string): Promise<ApiListResponse>;
  createFund(data: Record<string, unknown>): Promise<ApiResponse>;
  updateFund(fundId: string, updates: Record<string, unknown>): Promise<{ error: Error | null }>;
  deleteFund(fundId: string): Promise<{ error: Error | null }>;

  // Goals
  listGoals(nonprofitId: string): Promise<ApiListResponse>;
  createGoal(data: Record<string, unknown>): Promise<ApiResponse>;
  updateGoal(goalId: string, updates: Record<string, unknown>): Promise<{ error: Error | null }>;
  softDeleteGoal(goalId: string): Promise<{ error: Error | null }>;

  // Donor Profiles
  upsertDonorProfile(
    data: Record<string, unknown>,
    onConflict?: UpsertOptions,
  ): Promise<ApiResponse>;

  // Bank Accounts
  listBankAccounts(nonprofitId: string): Promise<ApiListResponse>;

  // Query passthroughs
  queryDonations<T = Donation>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryVolunteerLogs<T = any>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
  queryFinancialAccounts<T = any>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
}

export declare const financialsApi: FinancialsApi;

// ── Events ────────────────────────────────────────────────────────────

export interface EventsApi {
  listGlobal(): Promise<ApiListResponse<Event>>;
  getWithNonprofit(eventId: string): Promise<ApiListResponse<Event>>;
  listRsvps(eventId: string): Promise<ApiListResponse<EventRsvp>>;
  checkRsvpStatus(eventId: string, profileId: string): Promise<ApiListResponse<EventRsvp>>;
  rsvp(
    eventId: string,
    profileId: string,
    metadata?: Record<string, unknown>,
  ): Promise<ApiResponse<EventRsvp>>;
  list(nonprofitId: string): Promise<ApiListResponse<Event>>;
  listChronological(nonprofitId: string): Promise<ApiListResponse<Event>>;
  tickets(eventIds: string[]): Promise<ApiListResponse<EventTicket>>;
  rsvps(eventIds: string[]): Promise<ApiListResponse<EventRsvp>>;
  userRsvps(profileId: string): Promise<ApiListResponse<{ event_id: string }>>;
  rsvpToEvent(eventId: string, profileId: string): Promise<ApiResponse<EventRsvp>>;
  cancelRsvp(eventId: string, profileId: string): Promise<{ error: Error | null }>;
  updateField(
    table: string,
    recordId: string,
    field: string,
    value: any,
  ): Promise<{ error: Error | null }>;
  updateGallery(eventId: string, galleryImages: string[]): Promise<{ error: Error | null }>;
  createTicketCheckout(params: Record<string, unknown>): Promise<ApiResponse>;
  listBuyerTicketOrders(buyerId: string): Promise<ApiListResponse<EventTicketOrder>>;
  getBuyerTicketOrder(orderId: string, buyerId: string): Promise<ApiResponse<EventTicketOrder>>;
  getBuyerTicketOrderBySession(
    sessionId: string,
    buyerId: string,
  ): Promise<ApiResponse<EventTicketOrder>>;
  listEventTicketSeats(eventId: string): Promise<ApiListResponse<EventTicketSeat>>;
  checkInTicketSeat(ticketId: string, checkedInBy: string): Promise<ApiResponse<EventTicketSeat>>;
  updateWhere(
    table: string,
    filters: Filters,
    data: Record<string, unknown>,
  ): Promise<{ error: Error | null }>;
  queryRsvps<T = EventRsvp>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
}

export declare const eventsApi: EventsApi;

// ── Campaigns ─────────────────────────────────────────────────────────

export interface CampaignEntityLink {
  id: string;
  campaign_id: string;
  entity_type: string;
  entity_id: string;
  created_at?: string | null;
}

export interface CampaignsApi {
  list(nonprofitId: string): Promise<ApiListResponse<Campaign>>;
  listOrdered(nonprofitId: string): Promise<ApiListResponse<Campaign>>;
  fetchDonations(nonprofitId: string): Promise<ApiListResponse<Donation>>;
  fetchGrantApplications(nonprofitId: string): Promise<ApiListResponse>;
  listCampaignEntities(campaignId: string): Promise<ApiListResponse<CampaignEntityLink>>;
  createCampaignEntity(payload: {
    campaign_id: string;
    entity_type: 'program' | 'event' | 'grant' | 'custom';
    entity_id: string;
  }): Promise<ApiResponse<CampaignEntityLink>>;
  deleteCampaignEntity(linkId: string): Promise<{ error: Error | null }>;
  update(id: string, data: Partial<Campaign>): Promise<ApiResponse<Campaign>>;
  create(data: Partial<Campaign>): Promise<ApiResponse<Campaign>>;
  delete(id: string): Promise<{ error: Error | null }>;
  queryCampaigns<T = Campaign>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
}

export declare const campaignsApi: CampaignsApi;

// ── Team ──────────────────────────────────────────────────────────────

export interface TeamApi {
  list(nonprofitId: string): Promise<ApiListResponse<TeamMember>>;
  invites(nonprofitId: string): Promise<ApiListResponse<TeamInvitation>>;
  updateMember(id: string, data: Partial<TeamMember>): Promise<ApiResponse<TeamMember>>;
  removeMember(id: string): Promise<{ error: Error | null }>;
  cancelInvite(inviteId: string): Promise<{ error: Error | null }>;
  sendInvitation(params: {
    nonprofitId: string;
    email: string;
    role?: string;
  }): Promise<ApiResponse>;
  verifyVolunteerLog(logId: string): Promise<{ error: Error | null }>;
  createManagedUser(params: Record<string, unknown>): Promise<ApiResponse>;
  createInvitation(data: Partial<TeamInvitation>): Promise<ApiResponse<TeamInvitation>>;
  createTeamMember(data: Partial<TeamMember>): Promise<ApiResponse<TeamMember>>;

  // Generic CRUD (toolkit management)
  updateRecord(table: string, id: string, data: Record<string, unknown>): Promise<ApiResponse>;
  createRecord(table: string, data: Record<string, unknown>): Promise<ApiResponse>;
  deleteRecord(table: string, id: string): Promise<{ error: Error | null }>;
  queryVolunteerLogs<T = any>(builder: QueryBuilder<T>): Promise<ApiListResponse<T>>;
}

export declare const teamApi: TeamApi;

// ── Admin ─────────────────────────────────────────────────────────────

export interface AdminApi {
  fetchStats(): Promise<AdminStats>;
  deleteNonprofit(id: string): Promise<{ error: Error | null }>;
  submitClaim(params: Record<string, unknown>): Promise<ApiResponse>;
  previewClaimAffiliation(params: Record<string, unknown>): Promise<ApiResponse>;
  resolveJoinInvite(params: Record<string, unknown>): Promise<ApiResponse>;
  refreshClaimStatus(params: Record<string, unknown>): Promise<ApiResponse>;
  reviewClaim(params: Record<string, unknown>): Promise<ApiResponse>;
  acceptJoinInvite(params: Record<string, unknown>): Promise<ApiResponse>;
  verifyDashboardReadiness(params: Record<string, unknown>): Promise<ApiResponse>;
  submitJoinRequest(params: Record<string, unknown>): Promise<ApiResponse>;
  forcePasswordReset(params: { userId: string; password: string }): Promise<ApiResponse>;
  createClaim(data: Record<string, unknown>): Promise<ApiResponse>;
  createProtocolRequest(data: Record<string, unknown>): Promise<{ error: Error | null }>;
  updateOnboardingLead(id: string, data: Record<string, unknown>): Promise<ApiResponse>;
  createOnboardingLead(data: Record<string, unknown>): Promise<ApiResponse>;
  listNonprofits(filters?: Filters, options?: ListOptions): Promise<ApiListResponse<Nonprofit>>;
  updateClaim(id: string, data: Record<string, unknown>): Promise<ApiResponse>;
}

export declare const adminApi: AdminApi;

// ── Integrations ──────────────────────────────────────────────────────

export interface IntegrationsApi {
  connectProvider(params: Record<string, unknown>): Promise<ApiResponse>;
  completeProviderAuth(params: Record<string, unknown>): Promise<ApiResponse>;
  getConnectorStatus(nonprofitId: string, provider?: string): Promise<ApiResponse>;
  getNormalizedConnectorStatus(nonprofitId: string): Promise<ConnectorStatusEntry[]>;
  syncConnector(params: Record<string, unknown>): Promise<ApiResponse>;
  disconnectProvider(params: Record<string, unknown>): Promise<ApiResponse>;
  discoverConnectorSchema(params: Record<string, unknown>): Promise<ApiResponse>;
  listConnectorRows(nonprofitId: string): Promise<ApiListResponse>;
  saveFieldMappings(params: Record<string, unknown>): Promise<ApiResponse>;
  planConnectorWrite(params: ConnectorWriteParams): Promise<ApiResponse>;
  commitConnectorWrite(params: ConnectorWriteParams): Promise<ApiResponse>;
  quickbooksAuth(params: Record<string, unknown>): Promise<ApiResponse>;
  quickbooksCallback(params: Record<string, unknown>): Promise<ApiResponse>;
  quickbooksSync(params: Record<string, unknown>): Promise<ApiResponse>;
  getQuickBooksConnection(nonprofitId: string): Promise<ApiListResponse>;
  salesforceAuth(params: Record<string, unknown>): Promise<ApiResponse>;
  salesforceCallback(params: Record<string, unknown>): Promise<ApiResponse>;
  salesforceSync(params: Record<string, unknown>): Promise<ApiResponse>;
  getSalesforceConnection(nonprofitId: string): Promise<ApiListResponse>;
  lglConnect(nonprofitId: string, apiKey: string): Promise<any>;
  lglSync(params: Record<string, unknown>): Promise<ApiResponse>;
  lglDryRun(nonprofitId: string): Promise<ApiResponse>;
  getLglConnection(nonprofitId: string): Promise<ApiListResponse>;
  lglDisconnect(nonprofitId: string): Promise<{ success: boolean }>;
  syncToAccounting(params: Record<string, unknown>): Promise<ApiResponse>;
  checkAllStatuses(nonprofitId: string): Promise<IntegrationStatuses>;
}

export declare const integrationsApi: IntegrationsApi;

// ── Intelligence ──────────────────────────────────────────────────────

export interface IntelligenceApi {
  philChat(params: {
    nonprofitId: string;
    prompt: string;
    history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
    conversationId?: string | null;
    campaignId?: string | null;
    clientDebugId?: string | null;
    providerHint?: 'anthropic';
    stream?: boolean;
  }): Promise<ApiResponse<PhilEnvelope>>;
  /** @deprecated Temporary bridge alias for Slice 2/3 callers; use `philChat`. */
  philV3Chat(params: {
    nonprofitId: string;
    prompt: string;
    history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
    conversationId?: string | null;
    campaignId?: string | null;
    clientDebugId?: string | null;
    providerHint?: 'anthropic';
    stream?: boolean;
  }): Promise<ApiResponse<PhilEnvelope>>;
  philTextTurn(params: PhilTextTurnParams): Promise<PhilTextTurnResult>;
  /** @deprecated Temporary bridge alias for follow-up cell callers; use `philTextTurn`. */
  philV3TextTurn(params: PhilTextTurnParams): Promise<PhilTextTurnResult>;
  philVoiceHealth(): Promise<ApiResponse>;
  philVoiceMint(params: { nonprofitId: string; memoryQueryHint?: string }): Promise<ApiResponse>;
  philVoiceMemoryAppend(params: { summary: string }): Promise<ApiResponse>;
  semanticSearch(params: { query: string; [key: string]: any }): Promise<ApiResponse>;
  generateEmbedding(text: string): Promise<ApiResponse>;
  collectiveDiscovery(params: Record<string, unknown>): Promise<ApiResponse>;
  getMissionEmbedding(nonprofitId: string): Promise<ApiResponse>;
  loadNonprofitBrain(nonprofitId: string): Promise<ApiResponse>;
  loadOperationalOrg(nonprofitId: string): Promise<ApiResponse>;
  syncOperationalOrg(params: Record<string, unknown>): Promise<ApiResponse>;
  getOrgInsights(nonprofitId: string): Promise<ApiResponse>;
  resolveCapabilityRoute(nonprofitId: string, capabilityKey: string): Promise<ApiResponse>;
  getPhilUserProfile(profileId: string): Promise<ApiResponse>;
  upsertPhilUserProfile(payload: Record<string, unknown>): Promise<ApiResponse>;
  getPhilMemberContext(nonprofitId: string, profileId: string): Promise<ApiResponse>;
  upsertPhilMemberContext(payload: Record<string, unknown>): Promise<ApiResponse>;
  listPhilTasks(nonprofitId: string, filters?: Record<string, unknown>): Promise<ApiResponse>;
  getPhilTask(id: string): Promise<ApiResponse>;
  createPhilTask(payload: Record<string, unknown>): Promise<ApiResponse>;
  updatePhilTask(id: string, payload: Record<string, unknown>): Promise<ApiResponse>;
  ensurePhilTask(params: Record<string, unknown>): Promise<ApiResponse>;
  listContextAssets(nonprofitId: string, filters?: Record<string, unknown>): Promise<ApiResponse>;
  createContextAsset(payload: Record<string, unknown>): Promise<ApiResponse>;
  updateContextAsset(id: string, payload: Record<string, unknown>): Promise<ApiResponse>;
  loadConversation(nonprofitId: string, userId: string, assistantKey: string): Promise<ApiResponse>;
  listConversations(
    nonprofitId: string,
    userId: string,
    assistantKey?: string,
  ): Promise<ApiResponse>;
  getConversationById(conversationId: string): Promise<ApiResponse>;
  saveConversation(
    nonprofitId: string,
    userId: string,
    assistantKey: string,
    messages: any[],
    options?: Record<string, unknown>,
  ): Promise<ApiResponse>;
  clearConversation(
    nonprofitId: string,
    userId: string,
    assistantKey: string,
  ): Promise<ApiResponse>;
  deleteConversation(conversationId: string): Promise<ApiResponse>;
  updateConversationTitle(conversationId: string, title: string): Promise<ApiResponse>;
  updateConversationState(
    conversationId: string,
    payload: Record<string, unknown>,
  ): Promise<ApiResponse>;
  branchConversation(params: {
    conversationId: string;
    messageIndex: number;
    branchLabel?: string | null;
    modeKey?: string | null;
  }): Promise<ApiResponse>;
  listMemoryEntries(nonprofitId: string, filters?: Record<string, unknown>): Promise<ApiResponse>;
  getPhilMemoryQuotaStatus(nonprofitId: string): Promise<
    ApiResponse & {
      data: {
        usageBytes: number;
        quotaBytes: number;
        remainingBytes: number;
        percentUsed: number;
        breakdown?: {
          candidateBytes: number;
          activeBytes: number;
          approvedBytes: number;
          documentBytes?: number;
        };
      } | null;
    }
  >;
  createMemoryEntry(payload: Record<string, unknown>): Promise<ApiResponse>;
  updateMemoryEntry(id: string, payload: Record<string, unknown>): Promise<ApiResponse>;
  getMemoryDocument(
    nonprofitId: string,
    options?: { scope?: string | null; visibility?: string | null },
  ): Promise<ApiResponse>;
  saveMemoryDocument(payload: Record<string, unknown>): Promise<ApiResponse>;
  compileMemoryDocumentFromEntries(
    nonprofitId: string,
    options?: { scope?: string | null; visibility?: string | null },
  ): Promise<ApiResponse>;
  forgetMemoryEntry(
    id: string,
    opts?: { expectedEntityVersion?: number | string | null },
  ): Promise<ApiResponse>;
  captureConversationTurnMemories(params: {
    nonprofitId: string;
    conversationId?: string | null;
    lastUserMessage: string;
    lastAssistantMessage: string;
    assistantKey?: string | null;
  }): Promise<ApiResponse>;
  listGovernanceEvents(params: {
    nonprofitId: string;
    limit?: number;
    memoryWorkflowOnly?: boolean;
  }): Promise<ApiResponse>;
  getMemoryBundle(params: Record<string, unknown>): Promise<ApiResponse>;
  getAssistantRuntime(params: Record<string, unknown>): Promise<ApiResponse>;
  listWorkItems(nonprofitId: string, filters?: Record<string, unknown>): Promise<ApiResponse>;
  getWorkItemById(id: string): Promise<ApiResponse>;
  createWorkItem(payload: Record<string, unknown>): Promise<ApiResponse>;
  updateWorkItem(id: string, payload: Record<string, unknown>): Promise<ApiResponse>;
  editWorkItemArgs(params: {
    workItemId: string;
    edits: Record<string, string | number | boolean | null>;
    expectedEntityVersion: number | null;
  }): Promise<ApiResponse>;
  approveWorkItem(params: Record<string, unknown>): Promise<ApiResponse>;
  rejectWorkItem(params: Record<string, unknown>): Promise<ApiResponse>;
  logAction(params: Record<string, unknown>): Promise<{ error: Error | null }>;
  trackInteraction(params: Record<string, unknown>): Promise<{ error: Error | null }>;
}

export declare const intelligenceApi: IntelligenceApi;

// ── Toolkit ───────────────────────────────────────────────────────────

export interface ToolkitApi {
  fetch(table: string, nonprofitId: string): Promise<ApiListResponse>;
  save(table: string, id: string | null, data: Record<string, unknown>): Promise<ApiResponse>;
  remove(table: string, id: string): Promise<{ error: Error | null }>;
  fetchAll(nonprofitId: string): Promise<ToolkitData>;
}

export declare const toolkitApi: ToolkitApi;

// ── Analytics ─────────────────────────────────────────────────────────

export interface AnalyticsApi {
  track(
    eventName: string,
    props?: {
      profile_id?: string;
      nonprofit_id?: string;
      event_id?: string;
      [key: string]: any;
    },
  ): Promise<{ error: Error | null }>;
}

export declare const analyticsApi: AnalyticsApi;
export declare const track: AnalyticsApi['track'];

// ── Email ─────────────────────────────────────────────────────────────

export interface EmailApi {
  send(params: { to: string; subject: string; html: string }): Promise<ApiResponse>;
  sendClaimApproval(
    claimantEmail: string,
    claimantName: string,
    organizationName: string,
  ): Promise<ApiResponse>;
  sendClaimRejection(
    claimantEmail: string,
    claimantName: string,
    organizationName: string,
    reason: string,
  ): Promise<ApiResponse>;
}

export declare const emailApi: EmailApi;

// ── Client Portal ─────────────────────────────────────────────────────
