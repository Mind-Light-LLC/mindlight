import { describe, expect, it } from 'vitest';
import type { PhilV3Card } from '@/types/philV3Envelope';
import {
  addStateForRow,
  canonicalJson,
  faceLabel,
  findStagedWidgetAction,
  isStagedWidgetCard,
  matchStagedWidgetRow,
  readWidgetPreviewDraft,
  widgetPreviewBlockFor,
  workspaceLabel,
} from './widgetPreviewModel';

const descriptor = {
  version: 1,
  kind: 'view',
  title: 'Spring Gala RSVPs',
  tab: 'events',
  mark: 'rings',
  dataset: 'event_rsvps',
  aggregation: 'count',
  metric: 'rsvp_count',
  window: 'all',
  span: 'standard',
  detailLevel: 'summary',
  filters: [],
  summary: 'RSVPs against capacity',
};

const args = {
  name: 'Spring Gala RSVPs',
  summary: 'Tracks RSVPs for the Spring Gala.',
  kind: 'view',
  tab: 'events',
  face: 'goal',
  dataset: 'event_rsvps',
  descriptor,
  provenance: { promptSha256: 'a'.repeat(64) },
};

const staged = {
  taskActionVersion: 1,
  stepIndex: 0,
  intent: 'Stage stage_widget_create for approval',
  actionKind: 'assistant_action',
  target: 'stage_widget_create',
  args,
  risk: 'commits_on_approve',
};

describe('findStagedWidgetAction', () => {
  it('finds the one staged widget action on an answer', () => {
    expect(findStagedWidgetAction([staged])).toBe(staged);
  });

  it('ignores answers without one, with two, or with a different action', () => {
    expect(findStagedWidgetAction(null)).toBeNull();
    expect(findStagedWidgetAction('nope')).toBeNull();
    expect(findStagedWidgetAction([staged, { ...staged }])).toBeNull();
    expect(findStagedWidgetAction([{ ...staged, target: 'stage_workspace_create' }])).toBeNull();
    expect(findStagedWidgetAction([{ ...staged, risk: 'read_only' }])).toBeNull();
    expect(findStagedWidgetAction([{ ...staged, actionKind: 'navigate' }])).toBeNull();
    expect(findStagedWidgetAction([{ ...staged, args: null }])).toBeNull();
  });
});

describe('readWidgetPreviewDraft', () => {
  it('reads the name, place, face and view from the staged draft', () => {
    const draft = readWidgetPreviewDraft(staged as never);
    expect(draft).toEqual({
      name: 'Spring Gala RSVPs',
      summary: 'Tracks RSVPs for the Spring Gala.',
      tab: 'events',
      face: 'goal',
      view: {
        title: 'Spring Gala RSVPs',
        mark: 'rings',
        dataset: 'event_rsvps',
        detailLevel: 'summary',
        span: 'standard',
        summary: 'RSVPs against capacity',
      },
      args,
    });
  });

  it('keeps a draft with no parsable view, with view null', () => {
    const tool = { ...staged, args: { ...args, kind: 'tool', descriptor: { kind: 'tool' } } };
    expect(readWidgetPreviewDraft(tool as never)?.view).toBeNull();
    const badMark = { ...staged, args: { ...args, descriptor: { ...descriptor, mark: 'pie' } } };
    expect(readWidgetPreviewDraft(badMark as never)?.view).toBeNull();
    const badSet = { ...staged, args: { ...args, descriptor: { ...descriptor, dataset: 'x' } } };
    expect(readWidgetPreviewDraft(badSet as never)?.view).toBeNull();
  });

  it('reads a wide records view and falls back to the draft name and summary', () => {
    const wide = {
      ...staged,
      args: {
        ...args,
        descriptor: { ...descriptor, title: '', summary: '', span: 'wide', detailLevel: 'records' },
      },
    };
    expect(readWidgetPreviewDraft(wide as never)?.view).toMatchObject({
      title: 'Spring Gala RSVPs',
      span: 'wide',
      detailLevel: 'records',
      summary: 'Tracks RSVPs for the Spring Gala.',
    });
  });

  it('refuses a draft with no name or no place', () => {
    expect(readWidgetPreviewDraft({ ...staged, args: { ...args, name: ' ' } } as never)).toBeNull();
    expect(readWidgetPreviewDraft({ ...staged, args: { ...args, tab: '' } } as never)).toBeNull();
    expect(readWidgetPreviewDraft({ ...staged, args: undefined } as never)).toBeNull();
  });
});

describe('widgetPreviewBlockFor', () => {
  it('builds the client block for the org and thread', () => {
    const block = widgetPreviewBlockFor([staged], 'org-1', 'conv-1');
    expect(block).toMatchObject({ kind: 'widget_preview', nonprofitId: 'org-1' });
    expect(block?.conversationId).toBe('conv-1');
    expect(block?.draft.tab).toBe('events');
  });

  it('builds nothing without an org or a staged widget', () => {
    expect(widgetPreviewBlockFor([staged], '', null)).toBeNull();
    expect(widgetPreviewBlockFor([], 'org-1', null)).toBeNull();
  });
});

describe('isStagedWidgetCard', () => {
  const card = (actions: unknown[]): PhilV3Card =>
    ({ id: 'c', kind: 'action', title: 't', actions }) as PhilV3Card;
  it('matches a card whose only actions are the staged widget', () => {
    expect(isStagedWidgetCard(card([staged]))).toBe(true);
  });
  it('keeps any other card', () => {
    expect(isStagedWidgetCard(card([]))).toBe(false);
    expect(isStagedWidgetCard(card([staged, { ...staged, target: 'navigate' }]))).toBe(false);
    expect(isStagedWidgetCard({ id: 'c', kind: 'x', title: 't' } as PhilV3Card)).toBe(false);
  });
});

describe('labels', () => {
  it('names the workspace a person reads', () => {
    expect(workspaceLabel('events')).toBe('Events');
    expect(workspaceLabel('financials')).toBe('Finances');
    expect(workspaceLabel('discovery-map')).toBe('Discovery Map');
    expect(workspaceLabel(' ')).toBe('this workspace');
  });
  it('names the face, or nothing for an unknown one', () => {
    expect(faceLabel('goal')).toBe('Goal');
    expect(faceLabel('table')).toBe('Table');
    expect(faceLabel('pie')).toBeNull();
    expect(faceLabel(null)).toBeNull();
  });
});

describe('canonicalJson', () => {
  it('sorts keys at every depth and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: undefined } })).toBe(
      '{"a":{"d":[2,{"y":2,"z":1}]},"b":1}',
    );
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson(undefined)).toBe('null');
  });
});

describe('matchStagedWidgetRow', () => {
  const row = (id: string, status: string, rowArgs: unknown, cap = 'stage_widget_create') => ({
    id,
    status,
    capability_key: cap,
    draft_action: { kind: 'phil_v3_staged_action', taskAction: { args: rowArgs } },
  });

  it('finds the newest row staged with exactly these args, keys in any order', () => {
    const reordered = Object.fromEntries(Object.entries(args).reverse());
    const rows = [
      row('other', 'pending_approval', { ...args, name: 'Volunteer shifts' }),
      row('cap', 'pending_approval', args, 'stage_workspace_create'),
      row('mine', 'pending_approval', reordered),
      row('older', 'executed', args),
    ];
    expect(matchStagedWidgetRow(rows, args)).toEqual({ id: 'mine', status: 'pending_approval' });
  });

  it('finds nothing in a failed read or a list without the draft', () => {
    expect(matchStagedWidgetRow(null, args)).toBeNull();
    expect(matchStagedWidgetRow([null, 'x', { capability_key: 'stage_widget_create' }], args)).toBe(
      null,
    );
    expect(matchStagedWidgetRow([row('', 'pending_approval', args)], args)).toBeNull();
  });
});

describe('addStateForRow', () => {
  it('offers Add only while the row awaits a decision', () => {
    expect(addStateForRow({ id: 'w', status: 'pending_approval' })).toEqual({
      phase: 'ready',
      workItemId: 'w',
    });
    expect(addStateForRow({ id: 'w', status: 'approved' })).toEqual({
      phase: 'ready',
      workItemId: 'w',
    });
  });

  it('says what happened to a decided row, and when no row was found', () => {
    expect(addStateForRow({ id: 'w', status: 'executed' }).phase).toBe('added');
    expect(addStateForRow({ id: 'w', status: 'rejected' })).toEqual({
      phase: 'closed',
      note: 'This card was declined.',
    });
    expect(addStateForRow({ id: 'w', status: 'weird' })).toEqual({
      phase: 'closed',
      note: 'This draft has already been decided.',
    });
    expect(addStateForRow(null).phase).toBe('missing');
  });
});
