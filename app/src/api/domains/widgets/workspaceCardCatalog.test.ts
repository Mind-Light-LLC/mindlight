import { describe, expect, it } from 'vitest';
import {
  TASK_CARD_KEY_PATTERN,
  WORKSPACE_CARD_KEYS,
  WORKSPACE_CARD_TABS,
  isTaskCardKey,
  isViewCardKey,
  isWorkspaceCardKey,
  isWorkspaceCardTab,
  toTaskCardKey,
  toViewCardKey,
  workspaceCardSource,
} from './workspaceCardCatalog';
import type { WorkspaceCardKey } from './workspaceCardCatalog';

/** workspace_workflow_placements_key_check, the one database rule left on a key. */
const KEY_PATTERN = /^[a-z][a-z0-9.-]{0,79}$/;

/** What workspace_workflow_placements_known_key_check allowed before it was dropped. */
// prettier-ignore
const KEYS_THE_DATABASE_ALLOWED = {
  grants: ['applications', 'library', 'playbooks', 'approvals', 'audit'],
  financials: ['overview', 'income', 'funds', 'spending', 'tax'],
  donors: ['today', 'directory', 'segments', 'commitments', 'outreach', 'automations', 'reports'],
  programs: [
    'directory', 'portfolio', 'templates', 'people', 'enrolled',
    'campaigns', 'campaigns.case-builder', 'campaigns.quiet-phase', 'campaigns.timeline',
  ],
};

/** Static card keys for the five Workspace Genesis example boards on Programs. */
const GENESIS_EXAMPLE_CARD_KEYS = [
  // Housing Placements
  'households-searching',
  'placements-vs-contract',
  'unit-inspections',
  'landlords-to-call',
  'grants-paying-for-placements',
  // Food Distribution
  'households-this-week',
  'running-low',
  'saturday-volunteer-shifts',
  'pounds-vs-food-bank-target',
  'mobile-pantry-stops',
  // Spring Gala
  'raise-goal',
  'seats-sold',
  'sponsor-pledges',
  'ticket-check-in',
  'run-of-show',
  'auction-items',
  // Tutoring Matches
  'waiting',
  'reading-growth',
  'tutor-hours',
  'sessions',
  'consent',
  // LIHEAP Verification
  'applications-by-stage',
  'verifications-expiring',
  'assistance-paid-vs-allocation',
  'payment-proof',
  'weatherization-referrals',
] as const;

describe('workspace card catalog', () => {
  it('covers Home and the four working pages', () => {
    const tabs = ['home', 'programs', 'grants', 'donors', 'financials'];
    expect([...WORKSPACE_CARD_TABS]).toEqual(tabs);
    expect(Object.keys(WORKSPACE_CARD_KEYS).sort()).toEqual(tabs.sort());
    expect(isWorkspaceCardTab('home')).toBe(true);
    expect(isWorkspaceCardTab('settings')).toBe(false);
    expect(isWorkspaceCardTab(null)).toBe(false);
  });

  it('holds only keys the database pattern accepts, once per page', () => {
    for (const tab of WORKSPACE_CARD_TABS) {
      const keys: readonly string[] = WORKSPACE_CARD_KEYS[tab];
      expect(new Set(keys).size).toBe(keys.length);
      for (const key of keys) expect(key).toMatch(KEY_PATTERN);
    }
  });

  it('keeps every key the dropped database check allowed', () => {
    for (const tab of ['grants', 'financials', 'donors', 'programs'] as const) {
      for (const key of KEYS_THE_DATABASE_ALLOWED[tab]) {
        expect(isWorkspaceCardKey(tab, key), `${tab}: ${key}`).toBe(true);
      }
    }
  });

  it('accepts a card only on a page that can hold it', () => {
    expect(isWorkspaceCardKey('financials', 'runway')).toBe(true);
    expect(isWorkspaceCardKey('financials', 'money-flow')).toBe(true);
    expect(isWorkspaceCardKey('programs', 'finances.budgets')).toBe(true);
    expect(isWorkspaceCardKey('home', 'finances.runway')).toBe(true);
    expect(isWorkspaceCardKey('home', 'runway')).toBe(false);
    expect(isWorkspaceCardKey('donors', 'runway')).toBe(false);
    expect(isWorkspaceCardKey('grants', 'admin-settings')).toBe(false);
    expect(isWorkspaceCardKey('grants', 7)).toBe(false);

    const viewKey = toViewCardKey('12345678-1234-4321-8765-123456789abc');
    expect(viewKey).toMatch(KEY_PATTERN);
    expect(isViewCardKey(viewKey)).toBe(true);
    expect(isWorkspaceCardKey('grants', viewKey)).toBe(true);
    expect(isWorkspaceCardKey('home', viewKey)).toBe(true);
    expect(isViewCardKey('view.not-a-uuid')).toBe(false);
    expect(() => toViewCardKey('bad-id')).toThrow();

    const taskKey = toTaskCardKey('  12345678-1234-4321-8765-123456789ABC  ');
    expect(taskKey).toBe('task.12345678-1234-4321-8765-123456789abc');
    expect(taskKey).toMatch(KEY_PATTERN);
    expect(taskKey).toMatch(TASK_CARD_KEY_PATTERN);
    expect(isTaskCardKey(taskKey)).toBe(true);
    expect(isWorkspaceCardKey('grants', taskKey)).toBe(true);
    expect(isWorkspaceCardKey('home', taskKey)).toBe(true);
    expect(isTaskCardKey('task.not-a-uuid')).toBe(false);
    expect(isTaskCardKey(viewKey)).toBe(false);
    expect(() => toTaskCardKey('bad-task-id')).toThrow();
  });

  it.each([
    ['home', 'finances.runway', 'financials', 'runway', true],
    ['programs', 'grants.matches', 'grants', 'matches', true],
    ['financials', 'runway', 'financials', 'runway', false],
    // A dotted key whose first word is not another page is the page's own card.
    ['programs', 'campaigns.timeline', 'programs', 'campaigns.timeline', false],
  ] as const)('reads %s card %s as %s card %s', (tab, key, fromTab, fromKey, borrowed) => {
    expect(workspaceCardSource(tab, key)).toEqual({ tab: fromTab, key: fromKey, borrowed });
  });

  it('accepts all Workspace Genesis example card keys on programs without bare case tokens', () => {
    for (const key of GENESIS_EXAMPLE_CARD_KEYS) {
      expect(isWorkspaceCardKey('programs', key), key).toBe(true);
      expect(key, key).toMatch(KEY_PATTERN);
      expect(key, key).not.toMatch(/(^|[.-])case([.-]|$)/);
    }
  });

  it('borrows only cards their own page really has', () => {
    const borrowed = WORKSPACE_CARD_TABS.flatMap((tab) => {
      const keys: readonly WorkspaceCardKey[] = WORKSPACE_CARD_KEYS[tab];
      return keys.map((key) => workspaceCardSource(tab, key)).filter((source) => source.borrowed);
    });
    // Four on Home, one each in Grants and Donors, plus Program budgets and custom-workspace borrowed cards.
    expect(borrowed).toHaveLength(11);
    for (const source of borrowed) {
      expect(isWorkspaceCardKey(source.tab, source.key), source.key).toBe(true);
    }
  });
});
