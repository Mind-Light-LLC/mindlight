import { describe, expect, it } from 'vitest';
import { citationSourceGroup, navTargetForCitation } from './citationNavigation';
import { isValidNavigateTarget } from '../../lam/catalog/targets/navigation';
import type { PhilCitation } from '@/types/philEnvelope';

/**
 * Every citation kind the envelope carries. Kept as a literal rather than
 * derived, so ADDING a kind to `PhilCitationKind` fails the coverage test
 * below until someone decides where it opens. A silently unnavigable new kind is
 * how this surface ended up resolving three of eighteen.
 */
const ALL_KINDS = [
  'ledger',
  'program',
  'outcome',
  'opportunity',
  'chunk',
  'foundation',
  'user',
  'financial',
  'donation',
  'event',
  'campaign',
  'team',
  'nonprofit',
  'web',
  'sector',
  'transaction',
  'grant_allocation',
  'grant',
  'past_answer',
] as const;

/** Minimal well-formed citation for a kind. Only `kind` drives navigation. */
function cite(kind: (typeof ALL_KINDS)[number]): PhilCitation {
  return {
    kind,
    rowId: 'r1',
    chunkId: 'c1',
    score: 0.5,
    url: 'https://example.org',
  } as unknown as PhilCitation;
}

describe('navTargetForCitation', () => {
  it('never returns a target the LAM executor would refuse', () => {
    // The load-bearing property. This surface dispatches `navigate_mode`
    // directly, bypassing the executor, so the catalog check here is the ONLY
    // thing stopping a pill from opening a window the user cannot see.
    const leaks = ALL_KINDS.map((kind) => navTargetForCitation(cite(kind)))
      .filter((target): target is string => target !== null)
      .filter((target) => !isValidNavigateTarget(target));

    expect(leaks, `citation targets outside the navigate catalog: ${leaks.join(', ')}`).toEqual([]);
  });

  it('opens each kind at the row it came from', () => {
    expect(navTargetForCitation(cite('program'))).toBe('programs');
    // Outcomes live in the program spine; `programs:outcomes` is no longer a
    // destination (hidden 2026-09-02), so the program list is the door.
    expect(navTargetForCitation(cite('outcome'))).toBe('programs');
    expect(navTargetForCitation(cite('opportunity'))).toBe('grants');
    expect(navTargetForCitation(cite('foundation'))).toBe('grants');
    expect(navTargetForCitation(cite('past_answer'))).toBe('grants:library');
    expect(navTargetForCitation(cite('donation'))).toBe('donors');
    expect(navTargetForCitation(cite('financial'))).toBe('financials');
    expect(navTargetForCitation(cite('transaction'))).toBe('financials');
    expect(navTargetForCitation(cite('grant_allocation'))).toBe('financials:funds');
    // A nonprofit_grants row (the `grant` kind, 2026-09-15) opens the Grants window.
    expect(navTargetForCitation(cite('grant'))).toBe('grants');
    expect(navTargetForCitation(cite('team'))).toBe('team:directory');
    expect(navTargetForCitation(cite('event'))).toBe('events');
    expect(navTargetForCitation(cite('nonprofit'))).toBe('discovery-map');
  });

  it('renders a campaign citation inert while Fundraising is hidden', () => {
    // It PROPOSES `campaigns` and the catalog rejects it. That indirection is
    // deliberate: unhiding the tab restores the pill with no edit to the mapping.
    expect(isValidNavigateTarget('campaigns')).toBe(false);
    expect(navTargetForCitation(cite('campaign'))).toBeNull();
  });

  it('keeps a ledger citation inert rather than sending it to Home', () => {
    // The Mission Ledger is `isWindow: false`: real, writable, no window. This
    // returned 'home' until 2026-08-18, which was a wrong destination rather than
    // a coarse one.
    expect(navTargetForCitation(cite('ledger'))).toBeNull();
  });

  it('keeps kinds with no workspace row inert', () => {
    for (const kind of ['chunk', 'user', 'sector', 'web'] as const) {
      expect(navTargetForCitation(cite(kind)), `${kind} must not navigate`).toBeNull();
    }
  });

  it('tolerates an unknown future kind without throwing', () => {
    const future = { kind: 'quantum_receipt' } as unknown as PhilCitation;
    expect(() => navTargetForCitation(future)).not.toThrow();
    expect(navTargetForCitation(future)).toBeNull();
  });
});

describe('citationSourceGroup', () => {
  it('names a source group for every kind, never the generic fallback', () => {
    const generic = ALL_KINDS.filter(
      (kind) => citationSourceGroup(cite(kind)) === 'your workspace',
    );
    expect(generic, `kinds falling through to the generic label: ${generic.join(', ')}`).toEqual(
      [],
    );
  });

  it('falls back to the generic label only for an unknown kind', () => {
    const future = { kind: 'quantum_receipt' } as unknown as PhilCitation;
    expect(citationSourceGroup(future)).toBe('your workspace');
  });
});
