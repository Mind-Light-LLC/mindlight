/**
 * Tell a task run's owner what it did (Edge / Deno runtime). Phil always-on
 * program, track C2. Called by the `task_run` handler after the run's row is
 * written; never part of the run's own success.
 *
 * Order: flag off, nothing. Not worth a notice (notifyPolicy.ts
 * `planRunNotice`), nothing. Otherwise one inbox row for the owner, idempotent
 * on `run:<runId>`, and, unless it is only `info`, one `phil_notify` job to
 * decide text and email. Every failure is logged and swallowed: a notice that
 * could not be written must never turn a delivered run into a failed one.
 * No `any`, no em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import {
  type FinishedRun,
  isNotifyEnabled,
  planAlwaysOnRunNotice,
  planRunNotice,
} from './notifyPolicy.ts';
import { enqueueNotify, insertNotice } from './notifyStore.ts';

export interface RunNoticeInput extends FinishedRun {
  nonprofitId: string;
  /** The person the run acted for: the installer. */
  userId: string;
}

export interface RunNotifierOptions {
  /** Emit in-app `info` notices for scheduled cron runs even when `stagedCount` is 0. */
  includeScheduledInfoRuns?: boolean;
}

export type RunNotifier = (input: RunNoticeInput) => Promise<void>;

export function createRunNotifier(
  client: SupabaseClient,
  enabled: () => boolean = isNotifyEnabled,
  now: () => Date = () => new Date(),
  options: RunNotifierOptions = {},
): RunNotifier {
  const planner = options.includeScheduledInfoRuns ? planAlwaysOnRunNotice : planRunNotice;
  return async (input) => {
    if (!enabled()) return;
    const notice = planner(input);
    if (!notice) return;
    try {
      const scope = { nonprofitId: input.nonprofitId, userId: input.userId };
      const id = await insertNotice(
        client,
        { ...scope, sourceKind: 'task_run', sourceId: input.runId },
        notice,
      );
      if (!id) {
        console.warn('[phil-notify] notice not written', input.runId);
        return;
      }
      if (notice.urgency === 'info') return;
      const queued = await enqueueNotify(client, scope, id, now());
      if (queued === 'failed') console.warn('[phil-notify] delivery not queued', id);
    } catch (err) {
      console.warn('[phil-notify] notifier failed', err instanceof Error ? err.message : err);
    }
  };
}
