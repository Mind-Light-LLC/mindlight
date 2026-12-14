/**
 * Governance helpers that describe LIVE Phil signals for one organization.
 *
 * WHAT LEFT THIS FILE, AND WHY (2026-09-13, T356). It used to also build a
 * "governance state": a workspace memory policy (default visibility, approval
 * and auto-approve toggles, retention windows) and a per-staff capacity
 * allocation (monthly budgets, presets, assistant scopes). That state was
 * persisted to `localStorage["phil_ai_governance:<orgId>"]` and read back by
 * nothing but the panel that wrote it. No server path, no Edge function, and
 * no policy consulted it, so every one of those controls governed nothing
 * while reading as if it did. A control that controls nothing is a
 * transparency defect, not a feature preview: an administrator who switched
 * "Review conversational durable memory" on believed something changed.
 *
 * The controls that ARE enforced live in Settings > Team: the Phil autonomy
 * level (`philAutonomyPolicy.ts`, read per turn by the runner) and the Phil
 * quality review opt-out (`phil_org_allows_quality_review()`). When memory
 * governance ships for real it arrives with a server-side reader in the same
 * change, never as client-only state again.
 */
const RECENT_ACTIVITY_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const safeNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const formatRoleLabel = (value?: string | null) => {
  if (!value) return 'Unassigned';
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

export const buildGovernanceSnapshot = ({
  usage = null,
  memoryEntries = [],
  workItems = [],
  assistantRuns = [],
  team = [],
}: {
  usage?: Record<string, any> | null;
  memoryEntries?: Array<Record<string, any>>;
  workItems?: Array<Record<string, any>>;
  assistantRuns?: Array<Record<string, any>>;
  team?: Array<Record<string, any>>;
}) => {
  const now = Date.now();
  const recentCutoff = now - RECENT_ACTIVITY_WINDOW_DAYS * DAY_MS;
  const memberActivity: Record<
    string,
    {
      recentRuns: number;
      lifetimeRuns: number;
      failedRuns: number;
      pendingApprovalsRequested: number;
      rejectedActions: number;
      lastRunAt: string | null;
      assistantsUsed: string[];
    }
  > = Object.fromEntries(
    team
      .filter((member) => member?.profile_id)
      .map((member) => [
        member.profile_id,
        {
          recentRuns: 0,
          lifetimeRuns: 0,
          failedRuns: 0,
          pendingApprovalsRequested: 0,
          rejectedActions: 0,
          lastRunAt: null,
          assistantsUsed: [],
        },
      ]),
  );

  const assistantMixMap = new Map<string, number>();

  assistantRuns.forEach((run) => {
    const createdAt = Date.parse(run?.created_at || '') || 0;
    const isRecent = createdAt >= recentCutoff;
    const profileId = run?.profile_id;
    const assistantKey = run?.assistant_key || 'phil';

    if (isRecent) {
      assistantMixMap.set(assistantKey, (assistantMixMap.get(assistantKey) || 0) + 1);
    }

    if (!profileId) return;

    const activity =
      memberActivity[profileId] ||
      (memberActivity[profileId] = {
        recentRuns: 0,
        lifetimeRuns: 0,
        failedRuns: 0,
        pendingApprovalsRequested: 0,
        rejectedActions: 0,
        lastRunAt: null,
        assistantsUsed: [],
      });

    activity.lifetimeRuns += 1;
    if (isRecent) activity.recentRuns += 1;
    if (run?.run_status === 'failed') activity.failedRuns += 1;

    if (!activity.lastRunAt || createdAt > Date.parse(activity.lastRunAt)) {
      activity.lastRunAt = run.created_at;
    }

    if (!activity.assistantsUsed.includes(assistantKey)) {
      activity.assistantsUsed.push(assistantKey);
    }
  });

  workItems.forEach((item) => {
    const requesterId = item?.requested_by;
    if (!requesterId) return;

    const activity =
      memberActivity[requesterId] ||
      (memberActivity[requesterId] = {
        recentRuns: 0,
        lifetimeRuns: 0,
        failedRuns: 0,
        pendingApprovalsRequested: 0,
        rejectedActions: 0,
        lastRunAt: null,
        assistantsUsed: [],
      });

    if (item?.status === 'pending_approval') activity.pendingApprovalsRequested += 1;
    if (item?.status === 'rejected') activity.rejectedActions += 1;
  });

  const topAssistants = [...assistantMixMap.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 4)
    .map(([assistantKey, count]) => ({ assistantKey, count }));

  const activeMemberIds = Object.entries(memberActivity)
    .filter(([, activity]) => activity.recentRuns > 0)
    .map(([profileId]) => profileId);

  return {
    workspace: {
      totalRequestsAllTime: safeNumber(usage?.total_requests_all_time),
      monthlyGrantWrites: safeNumber(usage?.grant_writes_monthly),
      totalGrantWrites: safeNumber(usage?.grant_writes_count),
      activeOperators: activeMemberIds.length,
      teamSize: team.length,
    },
    memory: {
      totalEntries: memoryEntries.length,
      approvedCount: memoryEntries.filter((entry) => entry?.status === 'approved').length,
      candidateCount: memoryEntries.filter((entry) => entry?.status === 'candidate').length,
      privateCount: memoryEntries.filter((entry) => entry?.visibility === 'private').length,
      adminCount: memoryEntries.filter((entry) => entry?.visibility === 'admins').length,
      teamCount: memoryEntries.filter((entry) => !entry?.visibility || entry?.visibility === 'team')
        .length,
    },
    queue: {
      totalItems: workItems.length,
      pendingCount: workItems.filter((item) => item?.status === 'pending_approval').length,
      executingCount: workItems.filter((item) => item?.status === 'executing').length,
      rejectedCount: workItems.filter((item) => item?.status === 'rejected').length,
    },
    activity: {
      recentRunCount: assistantRuns.filter((run) => {
        const createdAt = Date.parse(run?.created_at || '') || 0;
        return createdAt >= recentCutoff;
      }).length,
      failedRunCount: assistantRuns.filter((run) => run?.run_status === 'failed').length,
      topAssistants,
      memberActivity,
      recentWindowDays: RECENT_ACTIVITY_WINDOW_DAYS,
    },
  };
};
