export type PendingWorkspaceRosterMember = {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  isWorkspaceAdmin: boolean;
  roles: string[];
  jobTitle: string | null;
  department: string | null;
};

export type PendingMemberUsageSnapshot = {
  daily_requests_count: number | null;
  grant_writes_monthly: number | null;
  grant_writes_reset_date?: string | null;
  pdf_exports_monthly: number | null;
  pdf_exports_reset_date?: string | null;
  file_uploads_count: number | null;
  storage_bytes: number | null;
  total_requests_all_time: number | null;
  last_request_date?: string | null;
};

/** Server-derived limits (nonprofits.plan_type + trial + nonprofits.ai_policy); matches claim_agent_credit. */
export type PendingAiLimitContext = {
  raw_plan_type?: string | null;
  trial_active?: boolean;
  effective_tier?: string;
  phil_daily_cap?: number;
  phil_monthly_token_cap?: number | null;
  phil_monthly_token_cap_override?: number | null;
  phil_monthly_tokens_used?: number;
  phil_monthly_tokens_remaining?: number;
  phil_monthly_tokens_prompt?: number;
  phil_monthly_tokens_completion?: number;
  phil_monthly_request_count?: number;
  phil_monthly_last_request_at?: string | null;
  phil_monthly_percent_remaining?: number | null;
  month_start?: string | null;
  phil_model_route?: string;
  phil_prompts_today?: number;
  limits_adjusted?: boolean;
  entitlement_cap_tier?: string | null;
  phil_daily_cap_override?: number | null;
};

export type PendingMemberOrgBillingSummary = {
  org: {
    id: string;
    name: string | null;
    logo_url: string | null;
    plan_type: string | null;
    contact_email: string | null;
    trial_ends_at?: string | null;
  };
  roster: PendingWorkspaceRosterMember[];
  usage: PendingMemberUsageSnapshot | null;
  aiLimits?: PendingAiLimitContext | null;
  personalUsage: { philAssistantRuns30d: number };
  primaryContact: {
    fullName: string;
    role: string;
    jobTitle: string | null;
    avatarUrl: string | null;
  } | null;
};
