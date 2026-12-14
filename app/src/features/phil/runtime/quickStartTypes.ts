import type { LucideIcon } from 'lucide-react';
import type { ProfileCompletenessSignal } from './profileCompleteness';

type CensusDomain = {
  count?: number | null;
  hasData?: boolean | null;
};

export type PhilQuickStartActivity = {
  grants?: CensusDomain | null;
  programs?: CensusDomain | null;
  campaigns?: CensusDomain | null;
  donors?: CensusDomain | null;
  financials?: CensusDomain | null;
  events?: CensusDomain | null;
  team?: CensusDomain | null;
} | null;

export type QuickStartPhase = 'setup' | 'first_productive_work' | 'resume' | 'opportunity';

export type QuickStartSourceTag =
  | 'setup.mission'
  | 'setup.ein'
  | 'setup.programs'
  | 'setup.team'
  | 'setup.financials'
  | 'setup.brand_assets'
  | 'setup.location_pin'
  | 'productive.draft_impact_story'
  | 'productive.grant_pipeline'
  | 'productive.fundraising_plan'
  | 'productive.donor_outreach'
  | 'resume.conversation'
  | 'resume.work_item_draft'
  | 'opportunity.matched_grants'
  | 'opportunity.upcoming_deadline';

export interface QuickStartResumePayload {
  kind: 'conversation' | 'work_item';
  id: string;
  title: string | null;
  updatedAt: string;
}

export interface QuickStartCard {
  id: string;
  phase: QuickStartPhase;
  title: string;
  deliverable: string;
  estimatedMinutes: number;
  icon: LucideIcon;
  accentKey: string;
  philPrompt: string;
  sourceTag: QuickStartSourceTag;
  resumePayload?: QuickStartResumePayload | null;
  sourceContext?: Record<string, unknown> | null;
  modeKey: string | null;
}

export interface RecentActivitySummary {
  recentConversations: Array<{ id: string; title: string | null; updatedAt: string }>;
  draftWorkItems: Array<{ id: string; title: string | null; updatedAt: string }>;
  fetchedAt: string;
}

export interface UpcomingDeadlinesSummary {
  matchedGrantsInWindow: number;
  nextGrantDeadline: { id: string; name: string | null; dueAt: string } | null;
}

export interface QuickStartFeatureFlags {
  enableRankerV1: boolean;
  enableOpportunityCards: boolean;
  enableResumeCards: boolean;
}

export interface QuickStartRankerInput {
  profileCompleteness: ProfileCompletenessSignal;
  dataCensus: PhilQuickStartActivity;
  recentActivity: RecentActivitySummary;
  upcomingDeadlines: UpcomingDeadlinesSummary;
  featureFlags: QuickStartFeatureFlags;
}

export const EMPTY_RECENT_ACTIVITY: RecentActivitySummary = {
  recentConversations: [],
  draftWorkItems: [],
  fetchedAt: '',
};

export const EMPTY_UPCOMING_DEADLINES: UpcomingDeadlinesSummary = {
  matchedGrantsInWindow: 0,
  nextGrantDeadline: null,
};
