/**
 * Opens dashboard Phil on the grants surface with a structured grant-draft prompt.
 *
 * Pure outbound dispatcher: it builds a prompt and fires one `open-phil`
 * CustomEvent (the same shell handoff `requestGovernedDraft`
 * use). It performs NO write itself. The downstream governed write is the manifest
 * `grant-create` action at APPROVE level: Phil proposes a `phil_work_items` row a
 * human approves in the Home inbox. No grant row is created from a model loop
 * without that work item.
 *
 * No `@lib/supabaseClient`. No `any`. No em dashes.
 */

/** Read-only snapshot of the grants portfolio, passed to Phil as context. */
export interface GrantsWorkspacePhilSnapshot {
  nonprofitName: string | null;
  totalApplications: number;
  openApplications: number;
}

function buildGrantDraftPrompt(snapshot: GrantsWorkspacePhilSnapshot): string {
  const org = snapshot.nonprofitName?.trim() || 'our organization';
  return [
    `You're helping me start a new grant application for ${org} in Mind Light.`,
    `Context from the Grants workspace: ${snapshot.totalApplications} application(s) total, ${snapshot.openApplications} open.`,
    `Ask me what I need (funder, opportunity name, amount, deadline, focus area) and propose a clean application to add.`,
    `Adding the grant needs my approval: prepare a grant-create draft and tell me exactly what to confirm. Do not create the application on your own.`,
  ].join(' ');
}

/**
 * Dispatch the grants-surface Phil draft handoff. Returns true when the event was
 * dispatched (a browser context), false otherwise (SSR / tests without a window),
 * so the caller can surface an honest fallback rather than imply AI ran.
 *
 * @param snapshot read-only grants portfolio context for the prompt.
 */
export function openPhilGrantDraft(snapshot: GrantsWorkspacePhilSnapshot): boolean {
  if (typeof window === 'undefined') return false;
  const prompt = buildGrantDraftPrompt(snapshot);
  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt,
        modeKey: 'phil',
        submitImmediately: true,
        sourceContext: {
          grantsWorkspaceDraft: {
            assistantIntent: 'grant_create',
            snapshot: {
              nonprofitName: snapshot.nonprofitName,
              totalApplications: snapshot.totalApplications,
              openApplications: snapshot.openApplications,
            },
          },
        },
      },
    }),
  );
  return true;
}
