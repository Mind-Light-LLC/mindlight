import api from '../../../client';
import { grantsApi } from '../../grants';
import { formatEmptyState } from '../../assistantActionGuidance';
import type { AssistantActionHandler } from '../../assistantActionsTypes';
import { resolveGrantSaveContext } from '../resolveGrantSaveContext';
import { GRANTS_CLIENT_META } from '../metadata/grants';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const edit = () => import('./grantsEdit');
// eslint-disable-next-line no-restricted-syntax -- Same split for the budget fix (cell T9).
const budget = () => import('./grantsBudgetRebalance');

/**
 * Phil's grants edit tools and the budget fix, one thin wrapper per client
 * tool in the grants metadata. The handler code loads on the first approved edit; a failed load
 * refuses with nothing written.
 */
const grantEditHandlers: Record<string, AssistantActionHandler> = Object.fromEntries(
  Object.entries(GRANTS_CLIENT_META)
    .filter(([, meta]) => meta.runs === 'client')
    .map(([name]): [string, AssistantActionHandler] => [
      name,
      async (payload, nonprofitId) => {
        try {
          const handler =
            (await edit()).grantEditHandlers[name] ?? (await budget()).grantBudgetHandlers[name];
          if (handler) return await handler(payload, nonprofitId);
          return { success: false, data: null, message: 'This grant edit is not available.' };
        } catch {
          return {
            success: false,
            data: null,
            message: 'I could not load the grant edit. Nothing changed; try again.',
          };
        }
      },
    ]),
);

function mergedDiscoveryNeuralBrain(
  prev: unknown,
  prefs: Record<string, unknown>,
): Record<string, unknown> {
  const base =
    prev && typeof prev === 'object' && !Array.isArray(prev)
      ? { ...(prev as Record<string, unknown>) }
      : {};
  return { ...base, phil_grant_discovery_prefs_v1: prefs };
}

const ALLOWED_RESTRICTION_TYPES = new Set([
  'unrestricted',
  'temporarily_restricted',
  'permanently_restricted',
]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function trimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function buildOptionalGrantCreateFields(payload: Record<string, unknown>): Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  const title = trimmedString(payload.title);
  if (title) extra.title = title;

  if (
    typeof payload.amount_awarded === 'number' &&
    Number.isFinite(payload.amount_awarded) &&
    payload.amount_awarded >= 0
  ) {
    extra.amount_awarded = payload.amount_awarded;
  }

  const periodStart = trimmedString(payload.project_period_start);
  if (periodStart) extra.project_period_start = periodStart;

  const periodEnd = trimmedString(payload.project_period_end);
  if (periodEnd) extra.project_period_end = periodEnd;

  const notes = trimmedString(payload.notes);
  if (notes) extra.notes = notes;

  if (
    typeof payload.restriction_type === 'string' &&
    ALLOWED_RESTRICTION_TYPES.has(payload.restriction_type)
  ) {
    extra.restriction_type = payload.restriction_type;
  }

  const reportDueRaw = trimmedString(payload.report_due_date);
  const reportDueDate = reportDueRaw && ISO_DATE_RE.test(reportDueRaw) ? reportDueRaw : null;

  if (Array.isArray(payload.reporting_requirements) && payload.reporting_requirements.length > 0) {
    if (
      payload.reporting_requirements.length === 1 &&
      reportDueDate &&
      payload.reporting_requirements[0] &&
      typeof payload.reporting_requirements[0] === 'object' &&
      !Array.isArray(payload.reporting_requirements[0])
    ) {
      extra.reporting_requirements = [
        {
          ...(payload.reporting_requirements[0] as Record<string, unknown>),
          due_date: reportDueDate,
        },
      ];
    } else {
      extra.reporting_requirements = payload.reporting_requirements;
    }
  } else if (reportDueDate) {
    extra.reporting_requirements = [{ report: 'Funder report', due_date: reportDueDate }];
  }

  return extra;
}

export const grantHandlers: Record<string, AssistantActionHandler> = {
  /** Phil's approved grant edits (application fields, milestones), loaded on first use. */
  ...grantEditHandlers,

  /** Intake UX: sliders + choices — persists `nonprofit_grant_profiles` prefs only (no pipeline row). */
  'grant-discovery-intake': async (payload, nonprofitId) => {
    const maxUsdRaw = payload.grant_target_max_usd ?? payload.amount;
    const maxUsd =
      typeof maxUsdRaw === 'number' && Number.isFinite(maxUsdRaw)
        ? Math.max(0, Math.round(maxUsdRaw))
        : Number.isFinite(Number(maxUsdRaw))
          ? Math.max(0, Math.round(Number(maxUsdRaw)))
          : null;

    const starting =
      typeof payload.discovery_starting_point === 'string'
        ? payload.discovery_starting_point.trim().slice(0, 128)
        : '';
    const horizonRaw = payload.deadline_horizon_days;
    let horizonDays: number | null = null;
    if (typeof horizonRaw === 'number' && Number.isFinite(horizonRaw)) {
      horizonDays = Math.max(7, Math.min(730, Math.round(horizonRaw)));
    } else if (typeof horizonRaw === 'string' && horizonRaw.trim()) {
      const n = Number(horizonRaw.trim());
      if (Number.isFinite(n)) horizonDays = Math.max(7, Math.min(730, Math.round(n)));
    }

    const focusNotes =
      typeof payload.grant_seek_focus_notes === 'string'
        ? payload.grant_seek_focus_notes.trim().slice(0, 2000)
        : '';

    const { data: rows, error: qErr } = await api.query('nonprofit_grant_profiles', (q) =>
      q.select('neural_brain').eq('nonprofit_id', nonprofitId).limit(1),
    );
    const row0 =
      Array.isArray(rows) && rows.length ? (rows[0] as { neural_brain?: unknown }) : null;

    // Jurisdiction preferences: optional arrays of country codes / scope levels
    const rawCountryCodes = payload.preferred_country_codes;
    const preferredCountryCodes = Array.isArray(rawCountryCodes)
      ? (rawCountryCodes as unknown[])
          .filter((s): s is string => typeof s === 'string' && s.length > 0)
          .slice(0, 10)
      : null;

    const rawJurisdictionLevels = payload.preferred_jurisdiction_levels;
    const preferredJurisdictionLevels = Array.isArray(rawJurisdictionLevels)
      ? (rawJurisdictionLevels as unknown[])
          .filter((s): s is string => typeof s === 'string' && s.length > 0)
          .slice(0, 5)
      : null;

    const prefs = {
      captured_at: new Date().toISOString(),
      starting_point: starting || null,
      deadline_horizon_days: horizonDays,
      focus_notes: focusNotes || null,
      // Jurisdiction context from Wave C schema — used when calling discoverForNonprofit
      preferred_country_codes: preferredCountryCodes,
      preferred_jurisdiction_levels: preferredJurisdictionLevels,
    };

    const neural_brain = mergedDiscoveryNeuralBrain(row0?.neural_brain, prefs);

    const upsertBody: Record<string, unknown> = { neural_brain };
    if (maxUsd != null) upsertBody.max_grant_amount = maxUsd;

    if (qErr) {
      return {
        success: false,
        data: null,
        message: 'Could not read your grant profile. Try again shortly.',
      };
    }

    const result = await grantsApi.upsertGrantProfileByNonprofit(nonprofitId, upsertBody);
    if (result.error) {
      const msg =
        typeof (result.error as { message?: unknown })?.message === 'string'
          ? (result.error as { message: string }).message
          : 'Could not save preferences.';
      return { success: false, data: null, message: msg };
    }

    const bits: string[] = [];
    if (starting) bits.push(`starting context saved`);
    if (maxUsd != null) bits.push(`~$${maxUsd.toLocaleString()} target ceiling`);
    if (horizonDays != null) bits.push(`${horizonDays}-day horizon`);
    const suffix = bits.length ? bits.join(' · ') : 'preferences recorded';

    return {
      success: true,
      data: result.data,
      message: `**Grant search preferences** updated (${suffix}). Ask me to rank opportunities again.`,
    };
  },

  'grant-create': async (payload, nonprofitId) => {
    if (payload.__nofo_intake === true) {
      const workItemId = trimmedString(payload.__work_item_id);
      if (!workItemId) {
        return {
          success: false,
          data: null,
          message: 'Missing staged NOFO work item id.',
        };
      }
      const { data, error } = await api.invoke('grant-api', {
        action: 'commit-rfp-intake',
        nonprofitId,
        workItemId,
        overrides: {
          title: payload.name,
          funder_name: payload.funder,
          amount_requested: payload.amount,
          deadline: payload.deadline,
          description: payload.summary,
        },
      });
      if (error) {
        const msg =
          typeof (error as { message?: unknown })?.message === 'string'
            ? (error as { message: string }).message
            : 'Could not commit staged NOFO grant.';
        return { success: false, data: null, message: msg };
      }
      const grantObj =
        data && typeof data === 'object' && !Array.isArray(data)
          ? ((data as { grant?: unknown }).grant as Record<string, unknown> | undefined)
          : undefined;
      const grantTitle =
        trimmedString(grantObj?.title) ?? trimmedString(payload.name) ?? 'Untitled Grant';
      return {
        success: true,
        data,
        message: `Grant **"${grantTitle}"** approved and created in your workspace.`,
      };
    }

    const grantData = {
      nonprofit_id: nonprofitId,
      funder_name: payload.funder || 'Unknown Funder',
      grant_name: payload.name || 'Untitled Grant',
      amount_requested: payload.amount || 0,
      status: payload.status || 'identified',
      deadline: payload.deadline || null,
      ...buildOptionalGrantCreateFields(payload),
    };
    const result = await grantsApi.create(grantData);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not create grant: ${result.error.message}`
        : `Grant **"${grantData.grant_name}"** added to your pipeline.`,
    };
  },

  'grant-list': async (_payload, nonprofitId) => {
    const result = await grantsApi.list(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return { success: false, data: [], message: 'Could not retrieve grants.' };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('grants'), isEmpty: true };
    }
    const summary = items
      .slice(0, 5)
      .map(
        (g) =>
          `- **${g.grant_name || g.funder_name || 'Untitled'}**: $${(g.amount_requested || 0).toLocaleString()} (${g.status || 'identified'})`,
      )
      .join('\n');
    return {
      success: true,
      data: items,
      message: `**${items.length}** grants in pipeline:\n${summary}${items.length > 5 ? `\n- ...and ${items.length - 5} more` : ''}`,
    };
  },

  'grant-draft-proposal': async (payload, nonprofitId) => {
    const result = await grantsApi.generateProposal({
      nonprofit_id: nonprofitId,
      grant_id: payload.grantId,
      program_description: payload.programDescription || '',
    });
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? 'Could not generate proposal draft. Make sure you have a grant selected.'
        : 'Proposal draft generated.',
    };
  },

  /**
   * Server-side jurisdiction-aware grant discovery (Wave C RPC).
   * Phil can invoke this to surface grants relevant to the nonprofit's
   * country and jurisdiction without requiring the user to navigate to the
   * Grants tab first.
   */
  'grant-discover-for-nonprofit': async (payload, nonprofitId) => {
    const includeAll = payload.include_all_countries === true;
    const rawCount = payload.match_count;
    const matchCount =
      typeof rawCount === 'number' && rawCount > 0 ? Math.min(Math.round(rawCount), 50) : 20;

    const result = await grantsApi.discoverForNonprofit(nonprofitId, {
      matchCount,
      includeAllCountries: includeAll,
    });

    if (result.error) {
      return {
        success: false,
        data: null,
        message: 'Could not run grant discovery. Try again shortly.',
      };
    }

    const grants = Array.isArray(result.data) ? result.data : [];
    const countryMatched = includeAll
      ? grants.length
      : grants.filter((g: { country_match?: boolean }) => g.country_match !== false).length;
    const jurisdictionNote = includeAll
      ? ' (all jurisdictions)'
      : ` (${countryMatched} in your jurisdiction)`;

    return {
      success: true,
      data: { grants: grants.slice(0, matchCount), total: grants.length },
      message:
        `Found **${grants.length}** active grant${grants.length !== 1 ? 's' : ''}${jurisdictionNote}. ` +
        `Open the **Grants tab** to review and save opportunities to your workspace.`,
    };
  },

  'grant-save-to-workspace': async (payload, nonprofitId) => {
    const contextResult = await resolveGrantSaveContext(payload, nonprofitId);
    if (!contextResult.success) {
      return {
        success: false,
        data: null,
        message: contextResult.message,
      };
    }

    const { grant, existingApplication, pursuitAssessment } = contextResult.data;
    const existingWritingProgress =
      existingApplication?.writing_progress &&
      typeof existingApplication.writing_progress === 'object'
        ? existingApplication.writing_progress
        : {};
    const nextStatus =
      existingApplication?.status && !['dismissed', 'declined'].includes(existingApplication.status)
        ? existingApplication.status
        : 'saved';

    const philPursuit = {
      decisionStatus: pursuitAssessment.decisionStatus,
      verifiedReasons: pursuitAssessment.verifiedReasons || [],
      verifiedBlockers: pursuitAssessment.verifiedBlockers || [],
      missingVerifiedInputs: pursuitAssessment.missingVerifiedInputs || [],
      verifiedMetrics: pursuitAssessment.verifiedMetrics || [],
      assistantRunId: pursuitAssessment.assistantRunId || null,
      sourceGrantId: grant.id,
      createdAt: payload.selectedByUserAt || new Date().toISOString(),
    };

    const result = await grantsApi.upsertApplication(
      {
        id: existingApplication?.id || undefined,
        nonprofit_id: nonprofitId,
        grant_opportunity_id: grant.id,
        status: nextStatus,
        amount_requested: grant.amount_max || grant.amount_min || 0,
        writing_progress: {
          ...existingWritingProgress,
          philPursuit,
        },
      },
      'nonprofit_id,grant_opportunity_id',
    );

    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `I validated the grant, but I could not save it into the workspace: ${result.error.message}`
        : `Saved **${grant.title || 'this grant'}** into the workspace with Phil's verified pursuit rationale attached.`,
    };
  },
};
