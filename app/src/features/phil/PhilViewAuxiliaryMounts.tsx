import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  profileApi,
  programsApi,
  setupStepKeyForConnector,
  teamApi,
  workspaceSetupApi,
} from '@api';
import {
  KnowledgeHub,
  type KnowledgeHubTabId,
  type KnowledgeHubTeamMember,
} from '@features/knowledge-hub';
import { describeInviteFailure } from '@lib/inviteFailure';
import { usePhilTabSessionDraft } from './hooks/usePhilTabSessionDraft';
import { usePhilInput, usePhilMessages, usePhilMessagesSetter } from './contexts/PhilStateContext';
import type { PhilFirstRunOnboardingPayload } from './components/PhilFirstRunOnboardingCard';

import { statedRolePatch, statedRolePhrase } from './workspaceSetupRole';

const PHIL_ONBOARDING_PROMPT_STORAGE_KEY = 'mindlight_phil_onboarding_prompt';

/**
 * Persist the Phil first-run onboarding card right after account creation.
 * Returns the failures grouped by kind so the caller can phrase the first
 * Phil prompt honestly: write failures mean the record was NOT updated, and
 * invitation failures mean nobody was emailed.
 *
 * `@api` NEVER throws: every method resolves with the normalized
 * `{ data, error }` envelope, including `invoke` for edge functions. A bare
 * `await` on a rejected write therefore reads as a success, which is how a
 * failed onboarding used to mark `confirm_programs` done with a fabricated
 * `confirmed_count` and tell Phil "Confirm what is now on our record". Every
 * write here destructures `error` and records it, mirroring the sibling
 * pattern in `PhilSetupLadderProgressMount` and the invite modals. The
 * invitation loop already did this; the other five writes did not.
 */
export async function persistWorkspaceSetupPayload(
  nonprofitId: string,
  userId: string,
  teamMembershipId: string | undefined,
  payload: PhilFirstRunOnboardingPayload,
): Promise<{ writeFailures: string[]; inviteFailures: string[] }> {
  const {
    department,
    inviteEmails,
    jobTitle,
    programs = [],
    recurringSubscriptions = [],
    selectedPlanTier = 'free',
    selectedTools = [],
  } = payload;
  const writeFailures: string[] = [];
  const rolePatch = statedRolePatch(jobTitle, department);

  if (Object.keys(rolePatch).length > 0) {
    const { error: profileError } = await profileApi.updateProfile(userId, rolePatch);
    if (profileError) writeFailures.push(`Profile update failed: ${profileError.message}`);

    if (teamMembershipId) {
      const { error: memberError } = await teamApi.updateMember(teamMembershipId, rolePatch);
      if (memberError) writeFailures.push(`Team role update failed: ${memberError.message}`);
    }
  }

  let attempted = 0;
  let created = 0;
  for (const program of programs) {
    if (!program.name.trim()) continue;
    attempted++;
    const { error: programError } = await programsApi.create(nonprofitId, {
      name: program.name.trim(),
      description: program.description.trim() || null,
      status: 'active',
    });
    if (programError) {
      writeFailures.push(
        `Program "${program.name.trim()}" was not created: ${programError.message}`,
      );
      continue;
    }
    created++;
  }

  // Only close the `confirm_programs` rung when EVERY program create landed.
  // The rung's `confirmed_count` is the number of rows actually written, not
  // the number submitted, and the `workspace_setup_seed_operations_rung`
  // trigger fires on the → done transition — never advance it on a partial
  // or fully-failed save, or it seeds the operations rung from a false
  // premise.
  if (attempted > 0 && attempted === created) {
    const { error: stepError } = await workspaceSetupApi.setStepStatus({
      nonprofitId,
      stepKey: 'confirm_programs',
      status: 'done',
      detail: { confirmed_count: created, source: 'phil_workspace_setup' },
    });
    if (stepError) writeFailures.push(`Confirm-programs step update failed: ${stepError.message}`);
  }

  for (const toolId of selectedTools) {
    const stepKey = setupStepKeyForConnector(toolId);
    if (!stepKey) continue;
    const { error: stepError } = await workspaceSetupApi.setStepStatus({
      nonprofitId,
      stepKey,
      status: 'active',
      detail: {
        selected_tools: selectedTools,
        recurring_subscriptions: recurringSubscriptions,
        selected_plan_tier: selectedPlanTier,
      },
    });
    if (stepError) {
      writeFailures.push(`Connector step "${stepKey}" update failed: ${stepError.message}`);
    }
  }

  const inviteFailures: string[] = [];
  for (const email of inviteEmails) {
    const { error } = await teamApi.sendInvitation({
      nonprofit_id: nonprofitId,
      email,
      role: 'staff',
    });
    if (error) inviteFailures.push(describeInviteFailure(email, error));
  }
  return { writeFailures, inviteFailures };
}

export function buildWorkspaceSetupPrompt(
  orgName: string | null | undefined,
  payload: PhilFirstRunOnboardingPayload,
  failures: { writeFailures?: string[]; inviteFailures?: string[] } = {},
): string {
  const writeFailures = failures.writeFailures ?? [];
  const inviteFailures = failures.inviteFailures ?? [];
  const {
    department = '',
    jobTitle = '',
    priorities,
    programs = [],
    recurringSubscriptions = [],
    responsibilities,
    selectedPlanTier = 'free',
    selectedTools = [],
  } = payload;
  const programsSummary =
    programs.length > 0
      ? programs.map((p) => `${p.name}${p.description ? ` (${p.description})` : ''}`).join('; ')
      : responsibilities;
  const subscriptionsSummary = [
    selectedTools.length > 0 ? `Connected stack: ${selectedTools.join(', ')}` : '',
    recurringSubscriptions.length > 0
      ? `Recurring subscriptions: ${recurringSubscriptions.map((s) => `${s.vendor} (${s.amount || 'unspecified'} ${s.cadence})`).join(', ')}`
      : '',
    `Mind Light plan: ${selectedPlanTier}`,
  ]
    .filter(Boolean)
    .join('. ');
  // When workspace writes failed, Phil must NOT assert the record was
  // updated or ask to "confirm what is now on our record" — that would be a
  // claim about state that was never written. Read the failures out loud and
  // ask the user to retry instead.
  const saveFailed = writeFailures.length > 0;
  const role = statedRolePhrase(jobTitle, department);
  const roleGap = role ? '' : ' My role is not on record yet.';
  const orgLabel = orgName || 'this organization';
  const base = saveFailed
    ? `I tried to set up ${orgLabel}${role}, but several workspace saves failed, so nothing should be treated as on our record yet.${roleGap} Intended active programs: ${programsSummary || 'none added yet'}. Intended active subscriptions: ${subscriptionsSummary || priorities}. Help me retry the failed saves before confirming anything.`
    : `I just set up ${orgLabel}${role}.${roleGap} Active programs: ${programsSummary || 'none added yet'}. Active subscriptions: ${subscriptionsSummary || priorities}. Confirm what is now on our record and guide me through our next setup or grant-fit step.`;
  const failureDirectives: string[] = [];
  if (saveFailed) {
    failureDirectives.push(
      `these workspace saves FAILED and nothing was committed to our record (I should retry): ${writeFailures.join(' ')}`,
    );
  }
  if (inviteFailures.length > 0) {
    failureDirectives.push(
      `these invitations FAILED and nobody was emailed: ${inviteFailures.join(' ')}`,
    );
  }
  const failureNote =
    failureDirectives.length > 0
      ? `\n\nBefore anything else, tell me verbatim that ${failureDirectives.join('; ')}`
      : '';
  return `${base}${failureNote}`;
}

/**
 * Persist the workspace-setup payload and build the prompt Phil should send
 * for the first rung, surfacing any write or invitation failures verbatim
 * instead of asserting the record was updated. Callers that need the raw
 * failure groups (e.g. for telemetry) can call `persistWorkspaceSetupPayload`
 * and `buildWorkspaceSetupPrompt` directly.
 *
 * The caller MUST guard `!nonprofit?.id || !user?.id` before calling; this
 * helper trusts that guard and never asserts success on a missing identity.
 */
export async function runWorkspaceSetupTurn(
  nonprofit: { id?: string; name?: string | null } | null | undefined,
  userId: string,
  teamMembershipId: string | undefined,
  payload: PhilFirstRunOnboardingPayload,
): Promise<string> {
  const nonprofitId = nonprofit?.id;
  if (!nonprofitId) {
    // Defensive: the caller guards `!nonprofit?.id`. If it ever stops, never
    // claim the record was updated on a missing identity.
    return buildWorkspaceSetupPrompt(nonprofit?.name, payload, {
      writeFailures: ['Workspace setup skipped: missing nonprofit identity.'],
      inviteFailures: [],
    });
  }
  const { writeFailures, inviteFailures } = await persistWorkspaceSetupPayload(
    nonprofitId,
    userId,
    teamMembershipId,
    payload,
  );
  return buildWorkspaceSetupPrompt(nonprofit?.name, payload, { writeFailures, inviteFailures });
}

export function PhilTabDraftMount({
  nonprofitId,
  userId,
  philBootstrapComplete,
  skipPhilTabDraftRestore,
  wrappedSetInput,
  activeConversationId,
  setActiveConversationId,
  lastDomain,
  setLastDomain,
  conversations,
  setConversations,
  persistMessages,
  sendInFlightRef,
  skipNextConversationSwitchHydrationRef,
}: {
  nonprofitId: string | null | undefined;
  userId: string | null | undefined;
  philBootstrapComplete: boolean;
  skipPhilTabDraftRestore: boolean;
  wrappedSetInput: (u: SetStateAction<string>) => void;
  activeConversationId: string | null;
  setActiveConversationId: Dispatch<SetStateAction<string | null>>;
  lastDomain: string | null;
  setLastDomain: Dispatch<SetStateAction<string | null>>;
  conversations: unknown[];
  setConversations: Dispatch<SetStateAction<unknown[]>>;
  persistMessages: Parameters<typeof usePhilTabSessionDraft>[0]['persistMessages'];
  sendInFlightRef: MutableRefObject<boolean>;
  skipNextConversationSwitchHydrationRef: MutableRefObject<boolean>;
}) {
  const messages = usePhilMessages();
  const input = usePhilInput();
  const setMessages = usePhilMessagesSetter();

  usePhilTabSessionDraft({
    nonprofitId,
    userId,
    philBootstrapComplete,
    skipTabDraftRestore: skipPhilTabDraftRestore,
    messages,
    setMessages,
    input,
    setInput: wrappedSetInput,
    activeConversationId,
    setActiveConversationId,
    lastDomain,
    setLastDomain,
    conversations: conversations as Parameters<typeof usePhilTabSessionDraft>[0]['conversations'],
    setConversations,
    persistMessages,
    sendInFlightRef,
    skipNextConversationSwitchHydrationRef,
  });

  return null;
}

export function PhilKnowledgeHubMount({
  isOpen,
  onClose,
  nonprofitId,
  team,
  initialTab,
}: {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId: string | undefined;
  team: Array<Record<string, unknown>>;
  initialTab?: KnowledgeHubTabId;
}) {
  return (
    <KnowledgeHub
      isOpen={isOpen}
      onClose={onClose}
      nonprofitId={nonprofitId}
      team={team as KnowledgeHubTeamMember[]}
      initialTab={initialTab}
    />
  );
}

export function PhilOnboardingStorageMount({
  handleEmptyStateSend,
}: {
  handleEmptyStateSend: (payload: {
    prompt: string;
    sourceContext?: Record<string, unknown> | null;
  }) => void;
}) {
  const messages = usePhilMessages();
  const hasChatBeyondGreeting = messages.length > 1;

  useEffect(() => {
    if (hasChatBeyondGreeting) return;
    try {
      const raw = localStorage.getItem(PHIL_ONBOARDING_PROMPT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        prompt?: string;
        autoSend?: boolean;
        sourceContext?: Record<string, unknown> | null;
      };
      if (parsed.autoSend === false) {
        return;
      }
      const prompt = parsed.prompt?.trim();
      if (!prompt) {
        localStorage.removeItem(PHIL_ONBOARDING_PROMPT_STORAGE_KEY);
        return;
      }
      localStorage.removeItem(PHIL_ONBOARDING_PROMPT_STORAGE_KEY);
      handleEmptyStateSend({
        prompt,
        sourceContext: parsed.sourceContext || { jobId: 'new_user_onboarding' },
      });
    } catch {
      localStorage.removeItem(PHIL_ONBOARDING_PROMPT_STORAGE_KEY);
    }
  }, [handleEmptyStateSend, hasChatBeyondGreeting]);

  return null;
}
