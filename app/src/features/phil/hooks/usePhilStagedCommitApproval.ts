/**
 * usePhilStagedCommitApproval: binds the `phil` commit callers (`@api`) + the active
 * workspace into one `approve(input)` function for `PhilStagedCommitCard`.
 *
 * It maps a `StagedCommitApprovalInput` to the matching `intelligenceApi` commit method,
 * then normalizes the Edge result with `readPhilCommitOutcome`. A transport error or a
 * `disabled` (flag-off) marker is surfaced honestly as not-ok, so the card never claims a
 * write that did not happen. The server enforces auth + the skill gate + `approved_by`;
 * this hook only routes the request.
 *
 * No `any`.
 */

import { useCallback } from 'react';
import {
  assistantActions,
  intelligenceApi,
  readPhilCommitOutcome,
  type PhilCommitOutcome,
} from '@api';
import type { StagedCommitApprovalInput } from '../runtime/stagedCommitAction';
import { withProposedIntakeSurface } from '../runtime/programIntakeSurface';
import { refreshOrgSlashSkills } from '../runtime/philOrgSkillsCatalog';

function errorOutcome(error: unknown): PhilCommitOutcome {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return { ok: false, disabled: false, text: message || 'The action could not be completed.' };
}

export type PhilStagedCommitApprover = (
  input: StagedCommitApprovalInput,
) => Promise<PhilCommitOutcome>;

/** Audit identity threaded onto governed assistant-action executions. */
export type PhilStagedCommitAudit = {
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  conversationId?: string | null;
};

export function usePhilStagedCommitApproval(
  nonprofitId: string | null | undefined,
  audit: PhilStagedCommitAudit = {},
): PhilStagedCommitApprover {
  const { userId, userEmail, userName, conversationId } = audit;
  return useCallback<PhilStagedCommitApprover>(
    async (input) => {
      const npId = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
      if (!npId) return { ok: false, disabled: false, text: 'No workspace is selected.' };

      switch (input.kind) {
        // Staged by the edge skill, executed by the SAME governed client write
        // path as "Generate this program" (usePhilProgramDraftCreate): the human
        // click IS the approval, so the trusted-UI escape hatch runs the handler
        // now and still emits an audit row. A model can never reach this branch
        // with the bypass set: model tool cards pass `fromAiToolSuggestion`,
        // which strips both flags in `sanitizeToolOriginatedAssistantPayload`.
        // The proposed starting tools are merged here, at approval time, from
        // the same deterministic proposer the card used to display them.
        case 'program_intake': {
          const resp = await assistantActions.execute(
            'program-create',
            { ...withProposedIntakeSurface(input.payload), skipApproval: true },
            npId,
            {
              userId: userId || undefined,
              userEmail: userEmail || undefined,
              userName: userName || undefined,
              conversationId: conversationId || null,
              assistantKey: 'programs',
            },
            { allowUnsafePayloadKeys: true },
          );
          return resp.success
            ? {
                ok: true,
                disabled: false,
                text: resp.message || 'Created with its starting tools. Find it under Programs.',
              }
            : {
                ok: false,
                disabled: false,
                text: resp.message || 'The program could not be created.',
              };
        }
        // Same trusted-UI pattern for a staged surface edit: the human click IS
        // the approval, and the handler revalidates the module against the
        // closed set before the authenticated manage-programs write.
        case 'surface_edit': {
          const resp = await assistantActions.execute(
            'program-surface-edit',
            {
              programId: input.programId,
              module: { type: input.moduleType, title: input.moduleTitle },
              skipApproval: true,
            },
            npId,
            {
              userId: userId || undefined,
              userEmail: userEmail || undefined,
              userName: userName || undefined,
              conversationId: conversationId || null,
              assistantKey: 'programs',
            },
            { allowUnsafePayloadKeys: true },
          );
          return resp.success
            ? { ok: true, disabled: false, text: resp.message || 'Tool added.' }
            : {
                ok: false,
                disabled: false,
                text: resp.message || 'The tool could not be added.',
              };
        }
        // The 990 functional class. The class on `input` is the human's card choice;
        // the Edge action re-runs the deterministic gate with it, re-asserts the org
        // scope in SQL, and performs the single audited UPDATE. Nothing about the
        // class is read out of anything the model staged.
        case 'expense_categorize': {
          const resp = await intelligenceApi.philExpenseCategorize({
            nonprofitId: npId,
            transactionId: input.transactionId,
            functionType: input.functionType,
          });
          return resp.error
            ? errorOutcome(resp.error)
            : readPhilCommitOutcome('expense_categorize', resp.data);
        }
        case 'grant_submit': {
          const resp = await intelligenceApi.philGrantSubmit({
            nonprofitId: npId,
            applicationId: input.applicationId,
          });
          return resp.error
            ? errorOutcome(resp.error)
            : readPhilCommitOutcome('grant_submit', resp.data);
        }
        case 'grant_outcome': {
          const resp = await intelligenceApi.philGrantOutcome({
            nonprofitId: npId,
            applicationId: input.applicationId,
            outcome: input.outcome,
            awardedAmount: input.awardedAmount,
            decisionNotes: input.decisionNotes,
          });
          return resp.error
            ? errorOutcome(resp.error)
            : readPhilCommitOutcome('grant_outcome', resp.data);
        }
        case 'mission_seed': {
          const resp = await intelligenceApi.philMissionSeed({
            nonprofitId: npId,
            draft: input.draft,
          });
          return resp.error
            ? errorOutcome(resp.error)
            : readPhilCommitOutcome('mission_seed', resp.data);
        }
        case 'mission_edit': {
          const resp = await intelligenceApi.philMissionEdit({
            nonprofitId: npId,
            section: input.section,
            entityId: input.entityId,
            field: input.field,
            newValue: input.newValue,
            rationale: input.rationale,
            citations: input.citations,
          });
          return resp.error
            ? errorOutcome(resp.error)
            : readPhilCommitOutcome('mission_edit', resp.data);
        }
        case 'skill_builder': {
          const resp = await intelligenceApi.philSkillBuilder({
            nonprofitId: npId,
            recipe: input.recipe,
          });
          const outcome = resp.error
            ? errorOutcome(resp.error)
            : readPhilCommitOutcome('skill_builder', resp.data);
          // The new /slug should light up in the composer immediately.
          if (outcome.ok) void refreshOrgSlashSkills(npId);
          return outcome;
        }
      }
      return { ok: false, disabled: true, text: 'This staged action is not supported.' };
    },
    [nonprofitId, userId, userEmail, userName, conversationId],
  );
}
