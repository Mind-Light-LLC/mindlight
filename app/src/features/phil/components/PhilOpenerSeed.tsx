import { useEffect, useRef } from 'react';
import { usePhilMessagesSetter } from '../contexts/PhilStateContext';
import { usePhilFirstTurn } from '../contexts/PhilFirstTurnContext';
import { usePhilRestingBrief } from '../hooks/usePhilRestingBrief';
import { buildPhilOpener, openerMemoryFromRuntime } from '../runtime/philOpener';
import { extractFirstName } from '../runtime/personalization';
import type { PhilWorkspaceShellProps } from '../philWorkspaceShellTypes';
import { PhilEmptyState } from './PhilEmptyState';

/** Pending items Phil reads ahead; the opener names one and counts the rest. */
const OPENER_ITEM_CAP = 3;

export interface PhilOpenerSeedProps {
  /** The `phil-ops` runtime payload; the opener waits for it so memory is real. */
  assistantRuntime: unknown;
  /** Fallback when the runtime carries no display name. */
  userName?: string | null;
  /** Read-only shared threads never get an opener. */
  disabled?: boolean;
}

function firstNameFrom(runtime: unknown, userName: string | null | undefined): string | null {
  const profile =
    runtime && typeof runtime === 'object'
      ? (runtime as { userProfile?: { display_name?: unknown } | null }).userProfile
      : null;
  const display = typeof profile?.display_name === 'string' ? profile.display_name : null;
  return extractFirstName(display) ?? extractFirstName(userName ?? null);
}

/**
 * Posts Phil's opening message into an empty thread, once, as soon as the
 * pending-approvals read and the runtime memory have both arrived. Renders
 * nothing. Mounted only while the thread is empty, so it never touches a thread
 * that already has turns; the setter also refuses a non-empty thread in case a
 * restore lands in the same tick.
 *
 * A failed approvals read drops the "right now" clause instead of claiming
 * nothing is waiting: the opener never reports an empty queue it did not read.
 */
export function PhilOpenerSeed({
  assistantRuntime,
  userName,
  disabled = false,
}: PhilOpenerSeedProps) {
  const setMessages = usePhilMessagesSetter();
  const firstTurn = usePhilFirstTurn();
  const brief = usePhilRestingBrief(OPENER_ITEM_CAP);
  const postedRef = useRef(false);

  useEffect(() => {
    if (postedRef.current || disabled || firstTurn || !assistantRuntime || brief.loading) return;
    postedRef.current = true;
    const content = buildPhilOpener({
      firstName: firstNameFrom(assistantRuntime, userName),
      pending: brief.error ? [] : brief.items,
      pendingTotal: brief.error ? 0 : brief.totalCount,
      memory: openerMemoryFromRuntime(assistantRuntime),
    });
    setMessages((prev) =>
      prev.length > 0 ? prev : [{ role: 'assistant', content, shouldType: true }],
    );
  }, [
    assistantRuntime,
    brief.error,
    brief.items,
    brief.loading,
    brief.totalCount,
    disabled,
    firstTurn,
    setMessages,
    userName,
  ]);

  return null;
}

/**
 * The empty thread as the workspace body mounts it: the purpose line, plus the
 * seed that replaces it with Phil's opening message. Takes the shell props whole
 * so the body (at its size cap) mounts it in one line.
 */
export function PhilEmptyThread({
  shell,
}: {
  shell: Pick<
    PhilWorkspaceShellProps,
    'surfaceAccentHex' | 'assistantRuntime' | 'user' | 'isReadOnlySharedThread'
  >;
}) {
  return (
    <>
      <PhilEmptyState accentHex={shell.surfaceAccentHex ?? null} />
      <PhilOpenerSeed
        assistantRuntime={shell.assistantRuntime}
        userName={shell.user?.name ?? null}
        disabled={shell.isReadOnlySharedThread}
      />
    </>
  );
}
