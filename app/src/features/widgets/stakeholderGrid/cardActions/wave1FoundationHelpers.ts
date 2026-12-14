import {
  clearinghouseApi,
  foundationGmsApi,
  type CreateFoundationSiteVisitInput,
  type FoundationGrantAward,
} from '@api';
import type { CardActionExecutionContext, CardActionFieldSpec } from './cardActionTypes';
import {
  isWave1PreviewScope,
  requireWave1TargetNonprofit,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

export function parseFoundationFields(spec: string): CardActionFieldSpec[] {
  if (!spec.trim()) return [];
  return spec.split('&&').map((chunk) => {
    const [c = 't', key = 'note', label = 'Note', defaultValue = '', opts = ''] = chunk
      .trim()
      .split('|');
    if (c !== 's') return { key, label, kind: c === 'n' ? 'number' : 'text', defaultValue };
    const options = opts.split(';').map((p) => {
      const eq = p.indexOf('=');
      return { value: p.substring(0, eq), label: p.substring(eq + 1) };
    });
    return { key, label, kind: 'select', defaultValue, options };
  });
}

export async function tryFoundationLive<T>(
  ctx: CardActionExecutionContext,
  fn: (pid: string) => Promise<T>,
): Promise<T | null> {
  if (isWave1PreviewScope(ctx)) return null;
  const out = await fn(ctx.principalId!.trim());
  if (out && typeof out === 'object' && 'error' in out) {
    const errVal = (out as { error?: unknown }).error;
    if (errVal) unwrapWave1Api({ data: null, error: errVal });
  }
  return out;
}

export function buildFoundationScenarioAward(
  ctx: CardActionExecutionContext,
  cents: number,
  yr: number,
): FoundationGrantAward {
  const preview = isWave1PreviewScope(ctx);
  const pid = preview ? ctx.principalId || 'preview-foundation-scope' : ctx.principalId!.trim();
  const nonprofitId = preview
    ? ctx.targetNonprofitId || 'preview-nonprofit-scope'
    : requireWave1TargetNonprofit(
        ctx,
        'Select a target nonprofit before running this bilateral Foundation action.',
      );
  const iso = `${yr}-06-15T18:00:00.000Z`;
  return {
    id: 'award-scenario-1',
    foundation_principal_id: pid,
    nonprofit_id: nonprofitId,
    rfp_id: null,
    submission_id: null,
    advised_fund_id: null,
    tenant_id: pid,
    award_number: `FND-${yr}-001`,
    award_title: ctx.orgName,
    award_amount_cents: cents,
    disbursed_cents: cents,
    restriction_type: 'program_restricted',
    grant_start_date: `${yr}-01-01`,
    grant_end_date: `${yr}-12-31`,
    status: 'active',
    agreement_signed_at: iso,
    approved_by: null,
    accepted_by: null,
    reporting_requirements: [],
    source_system: 'mindlight',
    source_record_id: null,
    created_at: iso,
    updated_at: iso,
    deleted_at: null,
  };
}

export const fetchLiveFoundationAwards = async (
  ctx: CardActionExecutionContext,
): Promise<FoundationGrantAward[]> =>
  (await tryFoundationLive(ctx, foundationGmsApi.listFoundationGrantAwards))?.data ?? [];

export const fetchLiveFoundationTranches = async (ctx: CardActionExecutionContext) =>
  (await tryFoundationLive(ctx, foundationGmsApi.listFoundationGrantTranches))?.data ?? [];

export const fetchLiveGranteeRoom = async (ctx: CardActionExecutionContext) => {
  if (isWave1PreviewScope(ctx)) return null;
  const targetId = requireWave1TargetNonprofit(
    ctx,
    'Select a target nonprofit before running this bilateral Foundation action.',
  );
  return tryFoundationLive(ctx, (pid) => clearinghouseApi.projectGranteeRoom(pid, targetId));
};

export const logFoundationSiteVisit = (
  ctx: CardActionExecutionContext,
  visitTitle: string,
  extra: Partial<CreateFoundationSiteVisitInput>,
) =>
  tryFoundationLive(ctx, (foundationPrincipalId) =>
    foundationGmsApi.createFoundationSiteVisit({
      foundationPrincipalId,
      nonprofitId: requireWave1TargetNonprofit(
        ctx,
        'Select a target nonprofit before running this bilateral Foundation action.',
      ),
      visitTitle,
      scheduledStartAt: new Date().toISOString(),
      ...extra,
    }),
  );
