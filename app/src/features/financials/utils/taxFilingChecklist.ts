/**
 * Filing checklist for Tax & 990 workplace.
 * Ready / Review states only — never invents a filed status.
 */

import type { ScheduleBWatchlist } from './scheduleBUtils';

export type FilingChecklistStatus = 'ready' | 'review';

/**
 * The door a blocked item needs, named rather than rendered. The model stays a
 * pure data function with unit tests; the consumer decides what a
 * `connect-source` affordance looks like. Without this the "connect books or
 * bank" line was prose in a checklist with no way to act on it.
 */
export type FilingChecklistAction = 'connect-source';

export type FilingChecklistItem = {
  id: string;
  title: string;
  detail: string;
  status: FilingChecklistStatus;
  action?: FilingChecklistAction;
};

export type FilingChecklistInput = {
  data990:
    | {
        totalExpenses?: number;
        functionalExpensesEstimated?: boolean;
        functionalCoverage?: number;
      }
    | null
    | undefined;
  scheduleB: ScheduleBWatchlist | null | undefined;
  hasNarrative: boolean;
  hasAnalysis: boolean;
};

export function buildFilingChecklist(input: FilingChecklistInput): FilingChecklistItem[] {
  const expenses = Number(input.data990?.totalExpenses || 0);
  const estimated = Boolean(input.data990?.functionalExpensesEstimated);
  const coverage = Math.round((input.data990?.functionalCoverage || 0) * 100);
  const disclose = input.scheduleB?.discloseCount ?? 0;
  const near = input.scheduleB?.nearCount ?? 0;

  const functionalReady = expenses > 0 && !estimated;
  const scheduleReady = disclose === 0 && near === 0;

  return [
    {
      id: 'functional',
      title: 'Functional expenses by program',
      detail: functionalReady
        ? 'Program / management / fundraising from tagged spend'
        : expenses <= 0
          ? 'No expense totals yet. Connect books or bank, then code function.'
          : `Split is still a labeled estimate (${coverage}% tagged). Code spend in Inbox to replace it.`,
      status: functionalReady ? 'ready' : 'review',
      ...(!functionalReady && expenses <= 0 ? { action: 'connect-source' as const } : {}),
    },
    {
      id: 'schedule-b',
      title: 'Schedule B thresholds',
      detail:
        disclose + near === 0
          ? 'No donors at or near the $5,000 disclosure bar this year'
          : [
              disclose > 0 ? `${disclose} at disclosure` : null,
              near > 0 ? `${near} near disclosure` : null,
            ]
              .filter(Boolean)
              .join(' · '),
      status: scheduleReady ? 'ready' : 'review',
    },
    {
      id: 'narrative',
      title: 'Part III narrative draft',
      detail: input.hasNarrative
        ? 'Working narrative on file — review before the accountant pack'
        : 'No narrative yet — run analysis or draft with the writing copilot',
      status: input.hasNarrative ? 'ready' : 'review',
    },
    {
      id: 'export',
      title: 'Accountant export path',
      detail: input.hasAnalysis
        ? 'Working-paper PDF ready from the header or export card below'
        : 'Export is available after the first compliance pass (or with current pre-fill)',
      status: 'ready',
    },
  ];
}
