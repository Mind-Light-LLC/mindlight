/**
 * Opens dashboard Phil on the Team workspace mode with a structured roster / org / ops prompt.
 * Uses the global `open-phil` handoff (see DashboardFrame) plus `submitImmediately` so work starts in-chat.
 */
export type TeamPhilSetupStepId = 'roster' | 'structure' | 'operations';

export type TeamWorkspacePhilSnapshot = {
  nonprofitName: string | null;
  activeTeammates: number;
  pendingInvites: number;
  roleGaps: number;
};

const PROMPTS: Record<TeamPhilSetupStepId, (snap: TeamWorkspacePhilSnapshot) => string> = {
  roster: (snap) => {
    const org = snap.nonprofitName?.trim() || 'our organization';
    return [
      `You're helping me run Team roster setup for ${org} in Mind Light.`,
      `Context from the dashboard: ${snap.activeTeammates} active teammate(s), ${snap.pendingInvites} pending invite(s), ${snap.roleGaps} teammate(s) missing role/job context.`,
      `Walk me through invites, roles, and ownership so delivery does not bottleneck — draft invite notes if useful.`,
      `Only admins can send invites or change permissions; tell me exactly what to click when I need to act.`,
    ].join(' ');
  },
  structure: (snap) => {
    const org = snap.nonprofitName?.trim() || 'our organization';
    return [
      `You're helping me shape operational org structure for ${org} in Mind Light.`,
      `Dashboard snapshot: ${snap.activeTeammates} active teammate(s), ${snap.pendingInvites} pending invite(s), ${snap.roleGaps} role clarity gap(s).`,
      `Help me map accountability on the org live map mindset — who owns what, handoffs, and gaps — and propose concrete next edits.`,
      `When I should change something in-product, navigate me or open the right workspace tab.`,
    ].join(' ');
  },
  operations: (snap) => {
    const org = snap.nonprofitName?.trim() || 'our organization';
    return [
      `You're helping me tune Team operations for ${org} in Mind Light (settings, permissions, coordination).`,
      `Dashboard snapshot: ${snap.activeTeammates} active teammate(s), ${snap.pendingInvites} pending invite(s), ${snap.roleGaps} role clarity gap(s).`,
      `Recommend settings and communication rhythms; stay execution-focused.`,
      `Remind me when only an owner/admin can change a control.`,
    ].join(' ');
  },
};

export function openPhilTeamWorkspaceSetup(
  stepId: TeamPhilSetupStepId,
  snapshot: TeamWorkspacePhilSnapshot,
): void {
  const prompt = PROMPTS[stepId](snapshot);
  const detail: Record<string, unknown> = {
    prompt,
    modeKey: 'team',
    submitImmediately: true,
    sourceContext: {
      teamWorkspaceSetup: {
        stepId,
        assistantIntent: 'team_workspace_setup',
        snapshot: {
          activeTeammates: snapshot.activeTeammates,
          pendingInvites: snapshot.pendingInvites,
          roleGaps: snapshot.roleGaps,
          nonprofitName: snapshot.nonprofitName,
        },
      },
    },
  };
  window.dispatchEvent(new CustomEvent('open-phil', { detail }));
}
