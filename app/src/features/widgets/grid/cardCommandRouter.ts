/**
 * Unified governed command router for running workspace cards and task widgets
 * across in-app chat, Voice (Web Speech / Sovereign Voice), SMS/RCS (Apple Messages),
 * Apple Messages for Business, and Siri Shortcuts.
 *
 * Reads answer immediately scoped to the sender's CardViewer role. Writes and
 * task runs over remote/voice channels always require explicit confirmation.
 */
import { isAuditorViewer } from './cardAccessPolicy';
import { canOpenCard, type CardViewer } from './cardVisibility';
import type { CardDefinition, CardPage } from './gridTypes';

export type WorkspaceCommandChannel =
  'in_app' | 'voice' | 'sms' | 'apple_messages' | 'siri_shortcut';

export type WorkspaceChannelCommand =
  | { readonly kind: 'open_card'; readonly targetQuery: string; readonly page?: CardPage }
  | { readonly kind: 'read_summary'; readonly targetQuery: string; readonly page?: CardPage }
  | {
      readonly kind: 'capture_card';
      readonly targetQuery: string;
      readonly detailText: string;
      readonly page?: CardPage;
    }
  | { readonly kind: 'run_task'; readonly taskQuery: string; readonly page?: CardPage }
  | { readonly kind: 'create_card'; readonly prompt: string; readonly page?: CardPage }
  | { readonly kind: 'approve_staged'; readonly approvalRef: string };

export interface ChannelGovernanceDecision {
  readonly allowed: boolean;
  readonly requiresConfirmation: boolean;
  readonly reason: string;
  readonly confirmationPrompt?: string;
}

const REMOTE_OR_VOICE_CHANNELS: ReadonlySet<WorkspaceCommandChannel> = new Set([
  'voice',
  'sms',
  'apple_messages',
  'siri_shortcut',
]);

/** Parses a spoken or texted utterance into a typed workspace card/task command. */
export function parseWorkspaceChannelUtterance(
  rawText: string,
  page?: CardPage,
): WorkspaceChannelCommand | null {
  const text = rawText.trim();
  if (!text) return null;

  const approveMatch = text.match(/^(?:approve|confirm)\s+#?([a-z0-9_-]{1,32})$/i);
  if (approveMatch?.[1]) {
    return { kind: 'approve_staged', approvalRef: approveMatch[1] };
  }

  const runMatch = text.match(
    /^(?:run|trigger|execute)\s+(?:the\s+)?(.+?)(?:\s+task|\s+workflow)?$/i,
  );
  if (runMatch?.[1]) {
    return { kind: 'run_task', taskQuery: runMatch[1].trim(), page };
  }

  const createMatch = text.match(
    /^(?:create|build|make)\s+(?:a\s+|an\s+)?(.+?)(?:\s+card|\s+widget)?$/i,
  );
  if (createMatch?.[1]) {
    return { kind: 'create_card', prompt: createMatch[1].trim(), page };
  }

  const captureMatch = text.match(
    /^(?:add|log|record)\s+(.+?)\s+(?:to|in|on)\s+(?:the\s+)?(.+?)(?:\s+card)?$/i,
  );
  if (captureMatch?.[1] && captureMatch[2]) {
    return {
      kind: 'capture_card',
      detailText: captureMatch[1].trim(),
      targetQuery: captureMatch[2].trim(),
      page,
    };
  }

  const openMatch = text.match(/^(?:open|show)\s+(?:the\s+)?(.+?)(?:\s+card)?$/i);
  if (openMatch?.[1]) {
    return { kind: 'open_card', targetQuery: openMatch[1].trim(), page };
  }

  return { kind: 'read_summary', targetQuery: text, page };
}

/** Matches a spoken/texted card title or key against the current page's catalog. */
export function resolveCardByQuery(
  query: string,
  cards: readonly CardDefinition[],
): CardDefinition | null {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;
  const exact = cards.find(
    (c) => c.key.toLowerCase() === normalized || c.title.toLowerCase() === normalized,
  );
  if (exact) return exact;
  return (
    cards.find(
      (c) =>
        c.title.toLowerCase().includes(normalized) || normalized.includes(c.title.toLowerCase()),
    ) ?? null
  );
}

/**
 * Evaluates role clearance and channel confirmation rules before executing
 * any card or task command from Voice, SMS/Apple Messages, or Siri.
 */
export function evaluateChannelCommandGovernance(args: {
  readonly command: WorkspaceChannelCommand;
  readonly channel: WorkspaceCommandChannel;
  readonly viewer: CardViewer;
  readonly targetCard?: CardDefinition | null;
}): ChannelGovernanceDecision {
  const { command, channel, viewer, targetCard } = args;

  if (targetCard && !canOpenCard(targetCard, viewer)) {
    return {
      allowed: false,
      requiresConfirmation: false,
      reason: `Your role does not have access to "${targetCard.title}".`,
    };
  }

  if (command.kind === 'read_summary' || command.kind === 'open_card') {
    return {
      allowed: true,
      requiresConfirmation: false,
      reason: 'Read-only card access permitted for viewer role.',
    };
  }

  if (isAuditorViewer(viewer) || viewer.tier >= 5) {
    return {
      allowed: false,
      requiresConfirmation: false,
      reason: 'Read-only or volunteer seats cannot run tasks or modify workspace records.',
    };
  }

  if (command.kind === 'approve_staged') {
    return {
      allowed: true,
      requiresConfirmation: false,
      reason: 'Explicit approval reference supplied by authorized member.',
    };
  }

  if (REMOTE_OR_VOICE_CHANNELS.has(channel)) {
    const actionLabel =
      command.kind === 'run_task'
        ? `run "${command.taskQuery}"`
        : command.kind === 'capture_card'
          ? `add details to "${targetCard?.title ?? command.targetQuery}"`
          : `draft a new "${command.prompt}" card`;
    return {
      allowed: true,
      requiresConfirmation: true,
      reason: 'Voice and messaging writes stage a draft and require explicit confirmation.',
      confirmationPrompt: `Staged request to ${actionLabel}. Confirm in Mind Light or reply APPROVE with your verification code.`,
    };
  }

  return {
    allowed: true,
    requiresConfirmation: false,
    reason: 'In-app action permitted for authorized member.',
  };
}
