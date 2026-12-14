import api from '@api/client';
import { intelligenceApi } from '../intelligence';
import type { AssistantActionPayload } from '../assistantActionsTypes';

export async function resolveGrantSaveContext(
  payload: AssistantActionPayload,
  nonprofitId: string,
) {
  const grantOpportunityId =
    typeof payload.grantOpportunityId === 'string' ? payload.grantOpportunityId : null;
  const rawAssessment = payload.pursuitAssessment ?? payload.decisionBrief;
  const pursuitAssessment =
    rawAssessment && typeof rawAssessment === 'object'
      ? (rawAssessment as {
          decisionStatus?: string;
          missingVerifiedInputs?: unknown[];
          verifiedReasons?: unknown;
          verifiedBlockers?: unknown;
          verifiedMetrics?: unknown;
          assistantRunId?: string | null;
        })
      : null;

  if (!grantOpportunityId) {
    return {
      success: false as const,
      message: 'I need a live grant opportunity before I can route this to the workspace.',
    };
  }

  if (!pursuitAssessment || pursuitAssessment.decisionStatus !== 'pursue') {
    return {
      success: false as const,
      message: 'Phil can only draft this for approval after a verified pursue recommendation.',
    };
  }

  if ((pursuitAssessment.missingVerifiedInputs || []).length > 0) {
    return {
      success: false as const,
      message:
        'This grant still has missing verified inputs, so I will not draft the workspace action yet.',
    };
  }

  const [grantRes, existingAppRes, routeRes] = await Promise.all([
    api.supabase
      .from('grant_opportunities')
      .select(
        'id, title, amount_min, amount_max, processing_state, grant_source_id, source_id, funder_name',
      )
      .eq('id', grantOpportunityId)
      .maybeSingle(),
    api.supabase
      .from('nonprofit_grant_applications')
      .select('id, status, writing_progress')
      .eq('nonprofit_id', nonprofitId)
      .eq('grant_opportunity_id', grantOpportunityId)
      .maybeSingle(),
    intelligenceApi.resolveCapabilityRoute(nonprofitId, 'grants.submission'),
  ]);

  if (grantRes.error || !grantRes.data) {
    return {
      success: false as const,
      message: 'I could not load that grant opportunity from the live workspace.',
    };
  }

  const grant = grantRes.data;

  if (grant.processing_state !== 'ready') {
    return {
      success: false as const,
      message: 'This grant is not in a verified-ready state yet, so it cannot move into execution.',
    };
  }

  const sourceRes = grant.grant_source_id
    ? await api.supabase
        .from('grant_sources')
        .select('id, name, enabled, last_run_stats')
        .eq('id', grant.grant_source_id)
        .maybeSingle()
    : { data: null, error: null };

  const grantSource = sourceRes.data;
  const probeStatus = grantSource?.last_run_stats?.probe_status || 'unknown';
  if (!grantSource?.enabled || probeStatus !== 'passed') {
    return {
      success: false as const,
      message:
        'This grant source is not enabled and probe-passed yet, so I will not draft the workspace action.',
    };
  }

  const route = routeRes.data || null;
  const routeReady =
    route?.owner?.assignment?.profile_id ||
    route?.approver?.assignment?.profile_id ||
    route?.owner?.position?.id ||
    route?.approver?.position?.id;

  if (!routeReady) {
    return {
      success: false as const,
      message:
        'No live grants.submission approval route is mapped for this workspace yet, so I cannot draft this safely.',
    };
  }

  return {
    success: true as const,
    data: {
      grant,
      grantSource,
      existingApplication: existingAppRes.data || null,
      approvalRoute: route,
      pursuitAssessment,
    },
  };
}
