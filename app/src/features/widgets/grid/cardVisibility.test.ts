import { describe, expect, it } from 'vitest';
import { getTeamRoleTier, TEAM_ROLE_TIER } from '@lib/teamRoleTiers';
import { cardCatalog, defaultLayout, removeCard } from './cardLayout';
import { defineCard } from './cardSizes';
import {
  cardViewerForRole,
  cardVisibility,
  caseRecordsHidden,
  groupVisibility,
  isCaseRecordCard,
  isViewerScope,
  ownProgramOnly,
  resolveCardRoleTier,
  ROLE_VISIBILITY_OVERRIDES,
  shownCards,
  viewerScopeAllows,
} from './cardVisibility';
import type { CardVisibilityOverrides } from './cardVisibility';
import { CARD_GROUPS } from './gridTypes';
import type { CardGroup } from './gridTypes';

const viewer = (role: string) => ({ role, tier: getTeamRoleTier(role) });
/** One letter for each tier from 0 to 6: f for full, s for summary, h for hidden. */
const byTier = (group: CardGroup) =>
  [0, 1, 2, 3, 4, 5, 6].map((tier) => groupVisibility(group, { tier })[0]).join('');
/** What each role sees of a group, in the same letters. */
const seen = (group: CardGroup, roles: string[], overrides?: CardVisibilityOverrides) =>
  roles.map((role) => groupVisibility(group, viewer(role), overrides)[0]).join('');

describe('groupVisibility', () => {
  it('follows the table in access.md, with the lesser view where a tier splits by role', () => {
    const table = ['fffsshh', 'fsshhhh', 'fsssshh', 'fffffss', 'fffffff'];
    expect(CARD_GROUPS.map(byTier)).toEqual(table);
  });

  it('gives an admin, finance and development the full view their tier splits on', () => {
    const split = ['admin', 'board_member', 'Finance', 'development_director', 'program_director'];
    expect(seen('accounts-and-payroll', split)).toBe('fsfss');
    expect(seen('donor-detail', split)).toBe('fssfs');
  });

  it('names only real roles in its overrides, each in the tier access.md gives it', () => {
    const named = Object.keys(ROLE_VISIBILITY_OVERRIDES).map(
      (role) => `${role} ${TEAM_ROLE_TIER[role]}`,
    );
    expect(named).toEqual(['admin 1', 'finance 2', 'development_director 2']);
  });

  it('takes the map it is given as the whole map', () => {
    const own = { volunteer: { 'money-totals': 'summary' }, staff: { grants: 'hidden' } } as const;
    expect(seen('money-totals', ['volunteer', 'intern'], own)).toBe('sh');
    expect(seen('grants', ['staff', 'member'], own)).toBe('hf');
    expect(seen('donor-detail', ['admin'], own)).toBe('s');
    expect(seen('donor-detail', ['admin'], { ...ROLE_VISIBILITY_OVERRIDES, ...own })).toBe('f');
  });

  it('hides every group from a tier or role it does not know, failing closed even with valid tier', () => {
    const lifted = { stranger: { grants: 'full' }, donor: { programs: 'full' } } as const;
    for (const tier of [99, 7, -1, 1.5, Number.NaN]) {
      for (const group of CARD_GROUPS) {
        expect(groupVisibility(group, { tier, role: 'stranger' }, lifted)).toBe('hidden');
      }
    }
    expect(seen('grants', ['nobody', ''])).toBe('hh');
    expect(groupVisibility('grants', { tier: getTeamRoleTier(null), role: null })).toBe('hidden');
    for (const badRole of [null, '', '   ', 'donor', 'none', 'stranger']) {
      for (const group of CARD_GROUPS) {
        expect(groupVisibility(group, { tier: 0, role: badRole }, lifted)).toBe('hidden');
        expect(groupVisibility(group, cardViewerForRole(badRole), lifted)).toBe('hidden');
      }
    }
    expect(resolveCardRoleTier('case_manager')).toBe(4);
    expect(groupVisibility('programs', cardViewerForRole('case_manager'))).toBe('full');
  });
});

describe('case and confidential record cards', () => {
  const caseCard = {
    key: 'case-notes',
    group: 'programs' as const,
    hasSummaryFace: true,
    caseRecord: true,
  };

  it('identifies case and confidential cards by flag, page, or key', () => {
    expect(isCaseRecordCard({ key: 'case-notes' })).toBe(true);
    expect(isCaseRecordCard({ key: 'cases.intake' })).toBe(true);
    expect(isCaseRecordCard({ key: 'confidential-shelter' })).toBe(true);
    expect(isCaseRecordCard({ key: 'roster', page: 'cases' })).toBe(true);
    expect(isCaseRecordCard({ key: 'roster', confidential: true })).toBe(true);
    expect(isCaseRecordCard({ key: 'programs' })).toBe(false);
    expect(isCaseRecordCard({ key: 'people' })).toBe(false);
  });

  it('denies volunteer, intern, donor, board, and missing or unknown roles from case cards', () => {
    for (const denied of [
      'volunteer',
      'intern',
      'donor',
      'board_member',
      'board_chair',
      '',
      'unknown_role',
    ]) {
      expect(caseRecordsHidden(cardViewerForRole(denied))).toBe(true);
      expect(cardVisibility(caseCard, cardViewerForRole(denied))).toBe('hidden');
    }
    expect(caseRecordsHidden(cardViewerForRole(null))).toBe(true);
    expect(caseRecordsHidden({ tier: 0 })).toBe(true);
    expect(cardVisibility(caseCard, cardViewerForRole(null))).toBe('hidden');

    for (const allowed of [
      'owner',
      'admin',
      'executive_director',
      'finance',
      'staff',
      'case_manager',
    ]) {
      expect(caseRecordsHidden(cardViewerForRole(allowed))).toBe(false);
      expect(cardVisibility(caseCard, cardViewerForRole(allowed))).toBe('full');
    }

    expect(
      cardVisibility(
        { key: 'programs', group: 'programs', hasSummaryFace: false },
        cardViewerForRole('volunteer'),
      ),
    ).toBe('full');
  });
});

describe('cardVisibility', () => {
  it('hides a card with no summary face from a person who would see a summary', () => {
    const plain = { group: 'money-totals', hasSummaryFace: false } as const;
    const sees = [plain, { ...plain, hasSummaryFace: true }].flatMap((card) =>
      ['owner', 'staff', 'intern'].map((role) => cardVisibility(card, viewer(role))),
    );
    expect(sees).toEqual(['full', 'hidden', 'hidden', 'full', 'summary', 'hidden']);
    const lifted = { staff: { 'money-totals': 'full' } } as const;
    expect(cardVisibility(plain, viewer('staff'), lifted)).toBe('full');
  });

  it('intersects custom card viewerScope with dataset clearance without widening access', () => {
    expect(isViewerScope('directors_and_up')).toBe(true);
    expect(isViewerScope('everyone_on_earth')).toBe(false);

    expect(viewerScopeAllows('all_allowed', viewer('intern'))).toBe(true);
    expect(viewerScopeAllows('all_allowed', cardViewerForRole('donor'))).toBe(false);
    expect(viewerScopeAllows('all_allowed', { tier: 0, role: '' })).toBe(false);
    expect(viewerScopeAllows('staff_and_up', viewer('staff'))).toBe(true);
    expect(viewerScopeAllows('staff_and_up', cardViewerForRole('case_manager'))).toBe(true);
    expect(viewerScopeAllows('staff_and_up', viewer('volunteer'))).toBe(false);
    expect(viewerScopeAllows('directors_and_up', viewer('program_director'))).toBe(true);
    expect(viewerScopeAllows('directors_and_up', viewer('manager'))).toBe(false);
    expect(viewerScopeAllows('leadership_only', viewer('executive_director'))).toBe(true);
    expect(viewerScopeAllows('leadership_only', viewer('admin'))).toBe(true);
    expect(viewerScopeAllows('leadership_only', viewer('board_member'))).toBe(false);

    expect(
      cardVisibility(
        { group: 'grants', hasSummaryFace: true, viewerScope: 'leadership_only' },
        viewer('staff'),
      ),
    ).toBe('hidden');

    expect(
      cardVisibility(
        { group: 'donor-detail', hasSummaryFace: true, viewerScope: 'all_allowed' },
        viewer('volunteer'),
      ),
    ).toBe('hidden');
  });
});

describe('ownProgramOnly', () => {
  it('marks the programs cards that volunteers and interns see for their own program', () => {
    const marked = ['staff', 'case_manager', 'volunteer', 'intern', 'donor', ''].map((role) =>
      ownProgramOnly('programs', cardViewerForRole(role)),
    );
    expect(marked).toEqual([false, false, true, true, false, false]);
    expect(ownProgramOnly('grants', viewer('volunteer'))).toBe(false);
  });
});

describe('shownCards', () => {
  const card = (key: string, group: CardGroup, hasSummaryFace = false) =>
    defineCard({ key, title: key, page: 'finances', group, hasSummaryFace, size: 'fixed' });
  const catalog = cardCatalog('finances', [
    card('runway', 'money-totals', true),
    card('payroll', 'accounts-and-payroll'),
    card('awards', 'grants'),
    card('income', 'money-totals'),
    card('funds', 'money-totals'),
  ]);
  const whole = defaultLayout([...catalog.keys()], catalog);
  const layout = Object.freeze(removeCard(whole, 'funds'));
  const shownTo = (role: string) =>
    shownCards(layout, catalog, viewer(role)).map(
      (entry) => `${entry.item.key} ${entry.visibility}`,
    );

  it('keeps page order and says how much of each card the viewer sees', () => {
    expect(shownTo('owner')).toEqual(['runway full', 'payroll full', 'awards full', 'income full']);
    expect(shownTo('finance')).toEqual(shownTo('owner'));
    expect(shownTo('operations')).toEqual(['runway full', 'awards full', 'income full']);
  });

  it('drops hidden cards, removed cards and cards the page does not know', () => {
    expect(shownTo('staff')).toEqual(['runway summary', 'awards full']);
    expect([shownTo('volunteer'), shownTo('nobody')]).toEqual([[], []]);
    expect(shownCards(layout, new Map(), viewer('owner'))).toEqual([]);
  });

  it('hands back the layout items and cards of the page, and leaves the layout whole', () => {
    const [first] = shownCards(layout, catalog, viewer('staff'), ROLE_VISIBILITY_OVERRIDES);
    expect(first?.item).toBe(layout[0]);
    expect(first?.card).toBe(catalog.get('runway'));
    expect(layout).toHaveLength(5);
  });
});
