import { describe, expect, it } from 'vitest';
import {
  chainFactAsks,
  chainGaps,
  chainLabel,
  chainRules,
  clientPackChain,
  mostSpecificClientCode,
  packGaps,
  ruleChanges,
  verbLabel,
  ruleFreshness,
  ruleTiming,
  rulesInForce,
  rulesReviewOverdue,
  todayIso,
  type ClientPack,
  type ClientPackRule,
} from './packs';
import { JURISDICTION_PACKS } from './jurisdictionPacks.generated';

const TODAY = '2026-09-14';

const rule = (over: Partial<ClientPackRule>): ClientPackRule => ({
  ref: 'XX:receipting.rule@1',
  version: 1,
  verb: 'issue_donation_acknowledgment',
  citation: 'Test Act s. 1',
  requirement: 'A test requirement.',
  needs: [],
  url: null,
  effectiveFrom: '2020-01-01',
  effectiveTo: null,
  verifiedAt: '2026-09-01',
  verifiedBy: 'A Person',
  reviewBy: '2027-09-01',
  supersedes: null,
  changeReason: null,
  changeKind: null,
  ...over,
});

const pack = (over: Partial<ClientPack>): ClientPack => ({
  code: 'XX',
  parent: null,
  name: 'Testland',
  version: '1.0.0',
  subdivisionPattern: '^[A-Z]{2}$',
  dimensions: {
    identity: 'unresearched',
    entityTypes: 'unresearched',
    filing: 'unresearched',
    receipting: 'covered',
    solicitation: 'unresearched',
    comms: 'unresearched',
    fundraisingRestrictions: 'unresearched',
    money: 'unresearched',
    taxonomy: 'unresearched',
    connectors: 'unresearched',
    residency: 'unresearched',
  },
  rules: [],
  facts: [],
  ...over,
});

const registry = (...packs: ClientPack[]) => new Map(packs.map((p) => [p.code, p]));

describe('the chain, derived the way the server derives it', () => {
  it('reads the real generated packs: a Florida org is governed by US then US-FL', () => {
    const chain = clientPackChain({ jurisdictionCode: 'us', state: ' fl ' });
    expect(chain.map((p) => p.code)).toEqual(['US', 'US-FL']);
    expect(mostSpecificClientCode(chain)).toBe('US-FL');
    expect(chainLabel(chain)).toBe('United States (federal) and Florida');
  });

  it('stops at the country for a state with no pack, and is empty for an unknown country', () => {
    expect(clientPackChain({ jurisdictionCode: 'US', state: 'TX' }).map((p) => p.code)).toEqual([
      'US',
    ]);
    expect(clientPackChain({ jurisdictionCode: 'ZZ', state: 'FL' })).toEqual([]);
    expect(clientPackChain({ jurisdictionCode: null, state: null })).toEqual([]);
    expect(mostSpecificClientCode([])).toBeNull();
  });

  it('skips an overlay whose parent is not the country it sits under', () => {
    const orphan = pack({ code: 'XX-AA', parent: 'YY', name: 'Orphan', subdivisionPattern: null });
    const chain = clientPackChain(
      { jurisdictionCode: 'XX', state: 'AA' },
      registry(pack({}), orphan),
    );
    expect(chain.map((p) => p.code)).toEqual(['XX']);
  });
});

describe('time is first-class: in force, upcoming, expired, overdue', () => {
  it('reads a version against the day asked about', () => {
    expect(ruleTiming(rule({ effectiveFrom: '2026-10-01' }), TODAY)).toBe('upcoming');
    expect(ruleTiming(rule({ effectiveTo: '2026-09-14' }), TODAY)).toBe('expired');
    expect(ruleTiming(rule({ effectiveTo: '2026-09-15' }), TODAY)).toBe('in_force');
    expect(ruleFreshness(rule({ reviewBy: '2026-09-13' }), TODAY)).toBe('review_overdue');
    expect(ruleFreshness(rule({ reviewBy: '2026-09-14' }), TODAY)).toBe('current');
  });

  it('lists only the rules in force, and flags the ones a person must re-read', () => {
    const p = pack({
      rules: [
        rule({ ref: 'a', reviewBy: '2026-01-01' }),
        rule({ ref: 'b', effectiveFrom: '2027-01-01' }),
        rule({ ref: 'c', effectiveTo: '2025-01-01' }),
      ],
    });
    expect(chainRules([p], TODAY)).toHaveLength(3);
    expect(rulesInForce([p], TODAY).map((v) => v.rule.ref)).toEqual(['a']);
    expect(rulesReviewOverdue([p], TODAY).map((v) => v.rule.ref)).toEqual(['a']);
    expect(rulesInForce([p], '2027-06-01').map((v) => v.rule.ref)).toEqual(['a', 'b']);
  });

  it('tells what changed and why, newest first, and nothing for a young pack', () => {
    const p = pack({
      rules: [
        rule({ ref: 'v1', version: 1, effectiveTo: '2025-12-31' }),
        rule({
          ref: 'v2',
          version: 2,
          effectiveFrom: '2026-01-01',
          supersedes: 1,
          changeReason: 'Indexed for inflation.',
          changeKind: 'indexed',
        }),
        rule({
          ref: 'fix',
          version: 2,
          effectiveFrom: '2024-01-01',
          supersedes: 1,
          changeReason: 'We had the threshold wrong.',
          changeKind: 'correction',
        }),
      ],
    });
    expect(ruleChanges([p], TODAY).map((v) => v.rule.ref)).toEqual(['v2', 'fix']);
    expect(ruleChanges(clientPackChain({ jurisdictionCode: 'US', state: 'FL' }), TODAY)).toEqual(
      [],
    );
  });
});

describe('gaps and facts', () => {
  it('reads gaps and fact asks off the chain in pack order, facts deduplicated', () => {
    const chain = clientPackChain({ jurisdictionCode: 'US', state: 'FL' });
    const gaps = chainGaps(chain);
    expect(gaps[0]).toMatch(/^United States \(federal\) \(US\) has not researched identity\.$/);
    expect(gaps).toContain('Florida (US-FL) has not researched filing.');
    expect(packGaps(pack({}))).toEqual([
      'Testland (XX) has not researched identity.',
      'Testland (XX) has not researched entity types.',
      'Testland (XX) has not researched filing.',
      'Testland (XX) has not researched solicitation.',
      'Testland (XX) has not researched communications rules.',
      'Testland (XX) has not researched fundraising restrictions such as raffles.',
      'Testland (XX) has not researched money and currency.',
      'Testland (XX) has not researched cause taxonomy.',
      'Testland (XX) has not researched books and bank connectors.',
      'Testland (XX) has not researched data residency.',
    ]);
    expect(verbLabel('send_solicitation')).toBe('sending a solicitation');
    expect(verbLabel('unknown_verb')).toBe('unknown_verb');
    expect(chainFactAsks(chain)).toEqual([
      {
        key: 'solicitation.registration_number.US-FL',
        label: expect.stringMatching(/^Registration number with the Florida Department/),
        pack: 'US-FL',
      },
    ]);
    const twice = pack({ facts: [{ key: 'k', label: 'one' }] });
    const again = pack({ code: 'XX-AA', parent: 'XX', facts: [{ key: 'k', label: 'two' }] });
    expect(chainFactAsks([twice, again]).map((f) => f.label)).toEqual(['one']);
  });

  it('only published rules ever reach the browser, and every one carries both clocks', () => {
    for (const p of JURISDICTION_PACKS) {
      for (const r of p.rules) {
        expect(r.effectiveFrom).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.reviewBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.verifiedBy.length).toBeGreaterThan(0);
        expect(r).not.toHaveProperty('quotedText');
        expect(r).not.toHaveProperty('contentHash');
        expect(r).not.toHaveProperty('when');
        expect(r).not.toHaveProperty('requires');
      }
    }
  });

  it('formats today in the local calendar', () => {
    expect(todayIso(new Date(2026, 8, 14, 23, 59))).toBe('2026-09-14');
  });
});
