import type {
  PendingAiLimitContext,
  PendingMemberUsageSnapshot,
} from './pendingMemberWorkspaceBilling/types';

export type WorkspaceBillingSummary = {
  org: {
    id: string;
    name: string | null;
    logo_url: string | null;
    plan_type: string | null;
    contact_email: string | null;
    trial_ends_at?: string | null;
  };
  usage: PendingMemberUsageSnapshot | null;
  aiLimits: PendingAiLimitContext | null;
  counts: {
    activeTeamMembers: number;
    events: number;
    campaigns: number;
    programs: number;
  };
};
