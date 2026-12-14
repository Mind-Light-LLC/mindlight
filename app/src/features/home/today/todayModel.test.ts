import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import { jurisdictionFactsFor, UNITED_STATES_FACTS } from '@lib/jurisdictionFacts';
import {
  isWorkspaceUnstarted,
  ledeFiguresFor,
  ledeModeFor,
  nextActionFor,
  type TodayFactsModel,
} from './todayModel';

const empty: TodayFactsModel = {
  programCount: 0,
  campaignCount: 0,
  openGrantsCount: 0,
  draftGrantsCount: 0,
  donationsConnected: false,
  donationsTotalLabel: null,
  jurisdiction: UNITED_STATES_FACTS,
};

const facts = (over: Partial<TodayFactsModel> = {}): TodayFactsModel => ({ ...empty, ...over });

/**
 * Resolved through the real mirror rather than hand-written, so these cases
 * exercise the same lookup the app uses. Canada today: no grant source in the
 * registry, and a partner rail that is declared but not deployed, so held.
 */
const CANADA = jurisdictionFactsFor({ jurisdiction_code: 'CA' });

describe('ledeModeFor', () => {
  it('puts attention ahead of everything, even on an unstarted workspace', () => {
    expect(ledeModeFor(empty, 1)).toBe('attention');
  });

  it('treats a workspace with no programs, campaigns, or grants as unstarted', () => {
    expect(ledeModeFor(empty, 0)).toBe('setup');
  });

  it('counts a grant draft as started, so setup copy stops appearing', () => {
    expect(ledeModeFor(facts({ draftGrantsCount: 1 }), 0)).toBe('caughtUp');
  });

  it('does not treat connected donations alone as a started workspace', () => {
    expect(isWorkspaceUnstarted(facts({ donationsConnected: true }))).toBe(true);
  });
});

describe('ledeFiguresFor', () => {
  it('drops every zero so the sentence never recites a count of none', () => {
    expect(ledeFiguresFor(facts({ programCount: 2 }))).toEqual([
      { count: 2, key: 'programs', tabId: 'programs' },
    ]);
  });

  it('keeps programs, campaigns, and grants in that order', () => {
    const figures = ledeFiguresFor(
      facts({ programCount: 1, campaignCount: 4, openGrantsCount: 2 }),
    );
    expect(figures.map((f) => f.tabId)).toEqual(['programs', 'campaigns', 'grants']);
  });

  it('carries the count on every figure so i18next can pluralize each clause', () => {
    // The noun and its predicate are separate keys pluralized by the SAME count,
    // which is what keeps "1 program is live" and "6 programs are live" in
    // agreement without the model composing any prose itself.
    const figures = ledeFiguresFor(facts({ programCount: 6, campaignCount: 1 }));
    expect(figures.map((f) => [f.key, f.count])).toEqual([
      ['programs', 6],
      ['campaigns', 1],
    ]);
  });
});

describe('nextActionFor', () => {
  it('sends an org with no programs to programs, not to a grant scan', () => {
    const action = nextActionFor(empty, 0, 'morning');

    expect(action.id).toBe('firstProgram');
    expect(action.primaryTarget).toBe('tab:programs');
    // The old copy promised matches that "fit your 0 programs". A null count
    // means the key takes no interpolation, so no zero can reach the sentence.
    expect(action.count).toBeNull();
  });

  it('offers the grant scan once there is real work to match against', () => {
    const action = nextActionFor(facts({ programCount: 3 }), 0, 'morning');

    expect(action.id).toBe('findGrant');
    expect(action.count).toBe(3);
    expect(action.primaryTarget).toBe('phil');
  });

  it('keeps approvals ahead of setup', () => {
    const action = nextActionFor(empty, 2, 'morning');
    expect(action.id).toBe('needsYou');
    expect(action.count).toBe(2);
  });

  it('picks drafts over a grant scan when a draft is open', () => {
    const action = nextActionFor(facts({ programCount: 2, draftGrantsCount: 1 }), 0, 'morning');
    expect(action.id).toBe('drafts');
    expect(action.count).toBe(1);
    expect(action.secondaryTarget).toBe('phil');
  });

  it('swaps the kicker key by scene only where the action is scene-dependent', () => {
    expect(nextActionFor(empty, 0, 'morning').sceneKickerKey).toBe('firstMove');
    expect(nextActionFor(empty, 0, 'evening').sceneKickerKey).toBe('beforeYouGo');
    // An approval queue reads the same at any hour, so it owns its own kicker.
    expect(nextActionFor(empty, 2, 'evening').sceneKickerKey).toBeNull();
  });

  it('falls through to the open pipeline once everything else is handled', () => {
    const action = nextActionFor(
      facts({ programCount: 2, openGrantsCount: 5, donationsConnected: true }),
      0,
      'morning',
    );
    expect(action.id).toBe('keepMoving');
    expect(action.count).toBe(5);
    expect(action.hasFootnote).toBe(false);
  });

  it('offers the US connect step while the rail is one we operate', () => {
    const action = nextActionFor(facts({ programCount: 1, openGrantsCount: 2 }), 0, 'morning');

    expect(action.id).toBe('connectDonations');
    expect(action.primaryTarget).toBe('tab:financials');
  });
});

describe('nextActionFor outside the United States', () => {
  it('does not offer a grant scan that has no source to query', () => {
    const action = nextActionFor(facts({ programCount: 3, jurisdiction: CANADA }), 0, 'morning');

    // Every source in the registry is a US portal, so "Ask Phil to scan" could
    // only ever come back empty for a Canadian org.
    expect(action.id).not.toBe('findGrant');
    // 'phil' is the scan target; the fallback must not send anyone there first.
    expect(action.primaryTarget).not.toBe('phil');
  });

  it('asks for the solicitation the org already has instead', () => {
    const action = nextActionFor(facts({ programCount: 3, jurisdiction: CANADA }), 0, 'morning');

    expect(action.id).toBe('addGrantNoSource');
    expect(action.primaryTarget).toBe('tab:grants');
    // The count still has to agree, the same way the US branch's does.
    expect(action.count).toBe(3);
  });

  it('keeps the singular when the org has one program', () => {
    const action = nextActionFor(facts({ programCount: 1, jurisdiction: CANADA }), 0, 'morning');

    expect(action.count).toBe(1);
    // Pluralization moved into the resource bundle with the rest of the copy,
    // so the count alone no longer proves the sentence reads right.
    expect(i18n.t(`nextAction.${action.id}.body`, { ns: 'home', count: action.count })).toContain(
      '1 program,',
    );
    expect(i18n.t(`nextAction.${action.id}.body`, { ns: 'home', count: 3 })).toContain(
      '3 programs',
    );
  });

  it('never offers a connect step for a rail that is held', () => {
    // openGrantsCount > 0 so the grant branch is skipped and the donations
    // branch is the one under test.
    const action = nextActionFor(
      facts({ programCount: 1, openGrantsCount: 2, jurisdiction: CANADA }),
      0,
      'morning',
    );

    expect(action.id).not.toBe('connectDonations');
    expect(action.primaryTarget).not.toBe('tab:financials');
    // It falls through to the pipeline rather than inventing a step.
    expect(action.id).toBe('keepMoving');
    expect(action.count).toBe(2);
  });

  it('does not let a held rail suppress a real approval or draft action', () => {
    expect(nextActionFor(facts({ jurisdiction: CANADA }), 2, 'morning').id).toBe('needsYou');
    const drafts = nextActionFor(
      facts({ draftGrantsCount: 1, jurisdiction: CANADA }),
      0,
      'morning',
    );
    expect(drafts.id).toBe('drafts');
    expect(drafts.count).toBe(1);
  });

  it('still sends an org with no programs to programs first', () => {
    // The jurisdiction gates the grant and donation steps only; the
    // programs-before-grants rule is about evidence, not geography.
    expect(nextActionFor(facts({ jurisdiction: CANADA }), 0, 'morning').id).toBe('firstProgram');
  });

  it('treats an unrecognized country the same conservative way', () => {
    const unknown = jurisdictionFactsFor({ country: 'ZZ' });
    const action = nextActionFor(facts({ programCount: 2, jurisdiction: unknown }), 0, 'morning');

    expect(action.primaryTarget).not.toBe('phil');
    expect(action.id).toBe('addGrantNoSource');
  });
});
