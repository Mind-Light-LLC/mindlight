/**
 * Tests for deterministic system status sentences across `phil_promises`,
 * `phil_jobs`, `phil_work_items`, and `task_runs`, plus unbacked status
 * sentence detection (Phil v1, workstream C2 & D2).
 *
 * No `any`, no em dashes.
 */

import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import {
  findUnbackedStatusSentences,
  jobStatusSentence,
  renderSystemStatusSummary,
  taskRunStatusSentence,
  workItemStatusSentence,
  type PhilPromise,
} from './mod.ts';

const basePromise: PhilPromise = {
  id: 'prom_1',
  nonprofitId: 'np_1',
  userId: 'usr_1',
  threadId: 'thr_1',
  statement: 'I will let you know when the Kindful import finishes.',
  kind: 'connector_import',
  dueAt: '2026-10-14T12:00:00.000Z',
  status: 'open',
  ownerJobId: 'job_1',
  keptAt: null,
  sourceTurnId: 'turn_1',
  createdAt: '2026-10-14T10:00:00.000Z',
};

Deno.test('taskRunStatusSentence | renders every task_runs status deterministically', () => {
  assertEquals(
    taskRunStatusSentence({ id: 'tr_1', title: 'Board packet', status: 'delivered' }),
    'Task "Board packet" finished and delivered its result.',
  );
  assertEquals(
    taskRunStatusSentence({
      id: 'tr_2',
      title: 'Board packet',
      status: 'delivered',
      stagedCount: 1,
    }),
    'Task "Board packet" finished and staged 1 item for your approval.',
  );
  assertEquals(
    taskRunStatusSentence({
      id: 'tr_3',
      title: 'Donor follow-ups',
      status: 'awaiting_approval',
      stagedCount: 3,
    }),
    'Task "Donor follow-ups" is waiting on your approval (3 items staged).',
  );
  assertEquals(
    taskRunStatusSentence({ id: 'tr_4', status: 'awaiting_approval' }),
    'The task run is waiting on your approval.',
  );
  assertEquals(
    taskRunStatusSentence({ id: 'tr_5', title: '990 tie-out', status: 'blocked' }),
    'Task "990 tie-out" is blocked and needs your input.',
  );
  assertEquals(
    taskRunStatusSentence({ id: 'tr_6', status: 'failed' }),
    'The task run stopped with an error.',
  );
});

Deno.test('workItemStatusSentence | renders every phil_work_items status deterministically', () => {
  assertEquals(
    workItemStatusSentence({
      id: 'wi_1',
      title: 'Send thank-you note',
      status: 'pending_approval',
    }),
    '"Send thank-you note" is waiting on your approval.',
  );
  assertEquals(
    workItemStatusSentence({ id: 'wi_2', title: 'Send thank-you note', status: 'approved' }),
    '"Send thank-you note" is approved.',
  );
  assertEquals(
    workItemStatusSentence({ id: 'wi_3', title: 'Send thank-you note', status: 'rejected' }),
    '"Send thank-you note" was declined.',
  );
  assertEquals(
    workItemStatusSentence({ id: 'wi_4', title: 'Send thank-you note', status: 'executed' }),
    '"Send thank-you note" is complete.',
  );
  assertEquals(
    workItemStatusSentence({ id: 'wi_5', title: 'Send thank-you note', status: 'failed' }),
    '"Send thank-you note" stopped with an error.',
  );
  assertEquals(
    workItemStatusSentence({ id: 'wi_6', title: '   ', status: 'cancelled' }),
    '"The staged item" was cancelled.',
  );
});

Deno.test(
  'jobStatusSentence | renders every phil_jobs status and progress deterministically',
  () => {
    assertEquals(
      jobStatusSentence({ id: 'j_1', kind: 'connector_import', status: 'pending' }),
      'The import is queued.',
    );
    assertEquals(
      jobStatusSentence({
        id: 'j_2',
        kind: 'donor_import',
        status: 'processing',
        progress: { done: 45, total: 120 },
      }),
      'The import is running (45 of 120 so far).',
    );
    assertEquals(
      jobStatusSentence({ id: 'j_3', kind: 'report', status: 'awaiting_approval' }),
      'The report is waiting on your approval.',
    );
    assertEquals(
      jobStatusSentence({ id: 'j_4', kind: 'follow_up', status: 'completed' }),
      'The follow-up is complete.',
    );
    assertEquals(
      jobStatusSentence({ id: 'j_5', kind: 'custom_job', status: 'failed' }),
      'The work stopped with an error.',
    );
    assertEquals(
      jobStatusSentence({ id: 'j_6', kind: 'report', status: 'cancelled' }),
      'The report was cancelled.',
    );
  },
);

Deno.test(
  'renderSystemStatusSummary | combines promises, active jobs, pending work items, and task runs',
  () => {
    const summary = renderSystemStatusSummary({
      now: new Date('2026-10-14T11:00:00.000Z'),
      promises: [basePromise],
      jobs: [
        {
          id: 'job_1',
          kind: 'connector_import',
          status: 'processing',
          progress: { done: 20, total: 50 },
        },
        { id: 'job_done', kind: 'report', status: 'completed' },
      ],
      workItems: [
        { id: 'wi_1', title: 'Approve Q3 board report', status: 'pending_approval' },
        { id: 'wi_2', title: 'Old item', status: 'executed' },
      ],
      taskRuns: [{ id: 'tr_1', title: 'Morning digest', status: 'delivered', stagedCount: 2 }],
    });

    assertEquals(summary.sentences, [
      {
        text: 'I said I would let you know when the Kindful import finishes. The import is running (20 of 50 so far).',
        sourceKind: 'promise',
        sourceId: 'prom_1',
      },
      {
        text: 'The import is running (20 of 50 so far).',
        sourceKind: 'job',
        sourceId: 'job_1',
      },
      {
        text: '"Approve Q3 board report" is waiting on your approval.',
        sourceKind: 'work_item',
        sourceId: 'wi_1',
      },
      {
        text: 'Task "Morning digest" finished and staged 2 items for your approval.',
        sourceKind: 'task_run',
        sourceId: 'tr_1',
      },
    ]);
    assertEquals(
      summary.text,
      'I said I would let you know when the Kindful import finishes. The import is running (20 of 50 so far). The import is running (20 of 50 so far). "Approve Q3 board report" is waiting on your approval. Task "Morning digest" finished and staged 2 items for your approval.',
    );
  },
);

Deno.test(
  'findUnbackedStatusSentences | flags status claims without backing state and passes backed or hedged sentences',
  () => {
    const emptyState = {
      hasActiveJobOrSync: false,
      hasPendingApproval: false,
      hasCompletedRunOrSync: false,
      hasOpenPromise: false,
    };

    const unbacked = findUnbackedStatusSentences(
      [
        'Your report is drafting right now.',
        'The transfer is waiting on your approval.',
        'Your donor import is complete.',
        'I will let you know when it finishes.',
        'Once you connect Kindful, your donors are imported automatically.',
        'The report is not drafting yet.',
      ].join(' '),
      emptyState,
    );

    assertEquals(unbacked, [
      'Your report is drafting right now.',
      'The transfer is waiting on your approval.',
      'Your donor import is complete.',
      'I will let you know when it finishes.',
    ]);

    const backed = findUnbackedStatusSentences(
      'Your report is drafting right now. The transfer is waiting on your approval.',
      {
        hasActiveJobOrSync: true,
        hasPendingApproval: true,
        hasCompletedRunOrSync: false,
        hasOpenPromise: false,
      },
    );
    assertEquals(backed, []);
  },
);
