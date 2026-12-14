import { describe, expect, it } from 'vitest';
import { MAX_CARD_NAV_AFFORDANCES, splitCardActions } from './philCardActions';
import { TASK_ACTION_SCHEMA_VERSION } from '../lam/schema/taskActionVersion';
import type { TaskActionV1 } from '../lam';

function action(over: Partial<TaskActionV1> & { actionKind: TaskActionV1['actionKind'] }) {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: 'Do the thing',
    target: 'grants',
    args: {},
    risk: 'read_only',
    ...over,
  } as TaskActionV1;
}

describe('splitCardActions', () => {
  it('returns empty piles for a card with no actions', () => {
    const empty = {
      navigations: [],
      applyActions: [],
      approveActions: [],
      editActions: [],
      watchActions: [],
    };
    expect(splitCardActions(undefined)).toEqual(empty);
    expect(splitCardActions([])).toEqual(empty);
  });

  it('separates a navigate step from a committing step', () => {
    const nav = action({ actionKind: 'navigate', target: 'grants:applications' });
    const write = action({ actionKind: 'assistant_action', target: 'grant-create', risk: 'draft' });

    const split = splitCardActions([nav, write]);

    expect(split.navigations).toHaveLength(1);
    expect(split.navigations[0].target).toBe('grants:applications');
    expect(split.navigations[0].root).toBe('grants');
    expect(split.navigations[0].action).toBe(nav);
    expect(split.applyActions).toEqual([write]);
    expect(split.editActions).toEqual([write]);
    expect(split.approveActions).toEqual([]);
    expect(split.watchActions).toEqual([]);
  });

  it('splits a commit onto Approve and a form patch onto Edit', () => {
    const edit = action({ actionKind: 'form_patch', target: 'domain_intake', risk: 'draft' });
    const approve = action({
      actionKind: 'assistant_action',
      target: 'grant-create',
      risk: 'commits_on_approve',
      stepIndex: 1,
    });
    const split = splitCardActions([edit, approve]);
    expect(split.editActions).toEqual([edit]);
    expect(split.approveActions).toEqual([approve]);
    expect(split.watchActions).toEqual([]);
    expect(split.applyActions).toEqual([edit, approve]);
  });

  it('DROPS a navigate step whose target is not in the closed catalog', () => {
    // The load-bearing case. The executor would refuse this target, so rendering
    // a control for it would be a button whose press does nothing, which is the
    // exact failure the nav affordance exists to end. It must not fall through to
    // the apply pile either.
    const { navigations, applyActions } = splitCardActions([
      action({ actionKind: 'navigate', target: 'totally-not-a-tab' }),
      action({ actionKind: 'navigate', target: 'impact' }),
    ]);

    expect(navigations).toEqual([]);
    expect(applyActions).toEqual([]);
  });

  it('prefers args.label, then intent, then a derived fallback', () => {
    const [labelled] = splitCardActions([
      action({
        actionKind: 'navigate',
        target: 'financials:spending:inbox',
        intent: 'Open Spending',
        args: { label: 'Open Spending › Inbox' },
      }),
    ]).navigations;
    expect(labelled.label).toBe('Open Spending › Inbox');

    const [fromIntent] = splitCardActions([
      action({ actionKind: 'navigate', target: 'donors:today', intent: 'Open Donors › Today' }),
    ]).navigations;
    expect(fromIntent.label).toBe('Open Donors › Today');

    const [derived] = splitCardActions([
      action({ actionKind: 'navigate', target: 'team:directory', intent: '   ' }),
    ]).navigations;
    expect(derived.label).toBe('Open team:directory');
  });

  it('truncates a runaway label instead of blowing out the footer', () => {
    const [nav] = splitCardActions([
      action({ actionKind: 'navigate', target: 'grants', args: { label: 'x'.repeat(200) } }),
    ]).navigations;
    expect(nav.label.length).toBeLessThanOrEqual(48);
    expect(nav.label.endsWith('…')).toBe(true);
  });

  it('dedupes repeated targets and caps the number of doors', () => {
    const dupes = splitCardActions([
      action({ actionKind: 'navigate', target: 'grants', stepIndex: 0 }),
      action({ actionKind: 'navigate', target: 'grants', stepIndex: 1 }),
    ]);
    expect(dupes.navigations).toHaveLength(1);

    const many = splitCardActions([
      action({ actionKind: 'navigate', target: 'grants', stepIndex: 0 }),
      action({ actionKind: 'navigate', target: 'donors', stepIndex: 1 }),
      action({ actionKind: 'navigate', target: 'programs', stepIndex: 2 }),
      action({ actionKind: 'navigate', target: 'events', stepIndex: 3 }),
    ]);
    expect(many.navigations).toHaveLength(MAX_CARD_NAV_AFFORDANCES);
    expect(many.navigations.map((n) => n.target)).toEqual(['grants', 'donors', 'programs']);
  });

  it('preserves card order within each half', () => {
    const first = action({ actionKind: 'form_patch', target: 'domain_intake', stepIndex: 0 });
    const second = action({ actionKind: 'open_modal', target: 'domain_intake', stepIndex: 2 });
    const { applyActions } = splitCardActions([
      first,
      action({ actionKind: 'navigate', target: 'grants', stepIndex: 1 }),
      second,
    ]);
    expect(applyActions).toEqual([first, second]);
  });

  it('never throws on a malformed action list', () => {
    const junk = [
      null,
      undefined,
      'nope',
      42,
      { actionKind: 'navigate' },
    ] as unknown as TaskActionV1[];
    expect(() => splitCardActions(junk)).not.toThrow();
    expect(splitCardActions(junk).navigations).toEqual([]);
  });
});
