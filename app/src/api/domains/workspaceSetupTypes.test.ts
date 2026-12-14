import { describe, expect, it } from 'vitest';
import {
  isSettled,
  selectNextSetupStep,
  selectWaitingSteps,
  setupProgress,
  setupStepKeyForConnector,
  type WorkspaceSetupRow,
  type WorkspaceSetupStatus,
} from './workspaceSetupTypes';

function row(
  step_key: string,
  sort_index: number,
  status: WorkspaceSetupStatus,
  extra: Partial<WorkspaceSetupRow> = {},
): WorkspaceSetupRow {
  return {
    id: `id-${step_key}`,
    nonprofit_id: 'org-1',
    step_key,
    sort_index,
    cost: 'owner_knowledge',
    status,
    unlocks: null,
    delegated_to_email: null,
    delegated_at: null,
    completed_at: null,
    detail: {},
    created_at: '2026-08-04T00:00:00Z',
    updated_at: '2026-08-04T00:00:00Z',
    ...extra,
  };
}

describe('selectNextSetupStep', () => {
  it('raises the lowest-ordered pending step', () => {
    const next = selectNextSetupStep([row('c', 30, 'pending'), row('a', 10, 'pending')]);
    expect(next?.step_key).toBe('a');
  });

  it('is insensitive to array order, using sort_index alone', () => {
    const next = selectNextSetupStep([row('z', 80, 'pending'), row('b', 20, 'pending')]);
    expect(next?.step_key).toBe('b');
  });

  it('continues an active step instead of starting a new one', () => {
    // Leaving mid-step and coming back must land where you were. A lower-ordered
    // pending step does NOT displace the one already in flight.
    const next = selectNextSetupStep([row('a', 10, 'pending'), row('b', 20, 'active')]);
    expect(next?.step_key).toBe('b');
  });

  it('never raises a waiting step, and continues past it', () => {
    // The whole point of delegation: having said "our bookkeeper has that", the
    // user must not be asked again, and the ladder must not stall behind it.
    const next = selectNextSetupStep([
      row('done', 10, 'done'),
      row('delegated', 20, 'waiting'),
      row('later', 30, 'pending'),
    ]);
    expect(next?.step_key).toBe('later');
  });

  it('returns null when everything is settled, which is the quiet state', () => {
    expect(selectNextSetupStep([row('a', 10, 'done'), row('b', 20, 'skipped')])).toBeNull();
  });

  it('returns null when the only unsettled work is waiting on someone else', () => {
    expect(selectNextSetupStep([row('a', 10, 'done'), row('b', 20, 'waiting')])).toBeNull();
  });

  it('returns null for an empty ladder rather than inventing a step', () => {
    expect(selectNextSetupStep([])).toBeNull();
  });
});

describe('selectWaitingSteps', () => {
  it('returns only delegated steps, in ladder order', () => {
    const waiting = selectWaitingSteps([
      row('second', 50, 'waiting'),
      row('first', 20, 'waiting'),
      row('nope', 30, 'pending'),
    ]);
    expect(waiting.map((r) => r.step_key)).toEqual(['first', 'second']);
  });
});

describe('setupProgress', () => {
  it('counts skipped as settled so the track can reach full', () => {
    const rows = [row('a', 10, 'done'), row('b', 20, 'skipped'), row('c', 30, 'pending')];
    expect(setupProgress(rows)).toEqual({ settled: 2, total: 3 });
  });

  it('does not count a waiting step as settled', () => {
    expect(setupProgress([row('a', 10, 'waiting')])).toEqual({ settled: 0, total: 1 });
  });

  it('reports zero of zero for an empty ladder without dividing', () => {
    expect(setupProgress([])).toEqual({ settled: 0, total: 0 });
  });
});

describe('isSettled', () => {
  it.each([
    ['done', true],
    ['skipped', true],
    ['pending', false],
    ['active', false],
    ['waiting', false],
  ] as const)('%s -> %s', (status, expected) => {
    expect(isSettled({ status })).toBe(expected);
  });
});

describe('setupStepKeyForConnector', () => {
  /**
   * These four pairs are the INVERSE of the Edge `providerForSetupStep` map
   * (`supabase/functions/_shared/phil/setupTurn.io.ts`). The two runtimes
   * cannot import each other, so both sides pin the same pairs and a one-sided
   * edit shows up as a failing test rather than as a rung that never closes.
   */
  it.each([
    ['plaid', 'connect_bank'],
    ['quickbooks', 'connect_accounting'],
    ['stripe', 'enable_giving'],
    ['salesforce', 'connect_donor_crm'],
  ] as const)('%s settles %s', (provider, stepKey) => {
    expect(setupStepKeyForConnector(provider)).toBe(stepKey);
  });

  it('settles the donor CRM rung for every catalogued CRM', () => {
    for (const provider of [
      'salesforce',
      'bloomerang',
      'donorperfect',
      'littlegreenlight',
      'blackbaud',
      'neoncrm',
      'kindful',
    ]) {
      expect(setupStepKeyForConnector(provider)).toBe('connect_donor_crm');
    }
  });

  it('settles the accounting rung for a general ledger, not for AP or expense tools', () => {
    expect(setupStepKeyForConnector('quickbooks')).toBe('connect_accounting');
    expect(setupStepKeyForConnector('financialedge')).toBe('connect_accounting');
    // Catalogued `accounting`, but neither is a ledger, so connecting one does
    // not answer where the books live.
    expect(setupStepKeyForConnector('billcom')).toBeNull();
    expect(setupStepKeyForConnector('expensify')).toBeNull();
  });

  it('returns null for a provider that settles no rung', () => {
    // paypal imports gifts somebody else took; the giving rail is Stripe Connect.
    expect(setupStepKeyForConnector('paypal')).toBeNull();
    // hubspot is catalogued marketing, not crm.
    expect(setupStepKeyForConnector('hubspot')).toBeNull();
    expect(setupStepKeyForConnector('mailchimp')).toBeNull();
    expect(setupStepKeyForConnector('who_is_this')).toBeNull();
  });

  it('is tolerant of case and padding from the connector status feed', () => {
    expect(setupStepKeyForConnector('  QuickBooks ')).toBe('connect_accounting');
    expect(setupStepKeyForConnector('PLAID')).toBe('connect_bank');
  });

  it('returns null rather than guessing for an absent provider', () => {
    expect(setupStepKeyForConnector(null)).toBeNull();
    expect(setupStepKeyForConnector(undefined)).toBeNull();
    expect(setupStepKeyForConnector('   ')).toBeNull();
  });
});
