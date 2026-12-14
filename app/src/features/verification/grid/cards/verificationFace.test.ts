import { describe, expect, it } from 'vitest';
import { readOf } from '../data/compliancePageData';
import { compliancePageFixture } from '../data/compliancePageFixture';
import { verificationChecklistModel, verificationFace } from './verificationFace';

function ready(input = compliancePageFixture()) {
  const face = verificationFace(input);
  if (face.state !== 'ready') throw new Error(`expected a ready face, got ${face.state}`);
  return face;
}

const states = (face: ReturnType<typeof ready>) => face.steps.map((step) => step.state);

describe('verificationFace', () => {
  it('says so when no organization is open', () => {
    expect(verificationFace(compliancePageFixture({ nonprofitId: null }))).toEqual({
      state: 'empty',
      sentence: 'No organization is open.',
    });
  });

  it('counts required steps only, so the optional listing never moves the number', () => {
    const face = ready();
    expect(face.line).toBe('1 of 2 steps done');
    expect(face.figure).toEqual({ value: 1, of: 2, unit: 'steps done' });
    expect(states(face)).toEqual(['done', 'todo', 'optional']);
    expect(face.steps.map((step) => [step.key, step.required, step.tabId])).toEqual([
      ['identity', true, 'identity'],
      ['organization', true, 'organization'],
      ['listing', false, 'go-live'],
    ]);
    const listed = ready(compliancePageFixture({ mapPresence: { is_published: true } }));
    expect(states(listed)).toEqual(['done', 'todo', 'done']);
    expect(listed.line).toBe('1 of 2 steps done');
  });

  it('needs both email and phone for identity, and names the one still missing', () => {
    const base = compliancePageFixture();
    const half = ready({ ...base, identity: { ...base.identity, phoneVerified: false } });
    expect(half.steps[0]).toMatchObject({
      state: 'todo',
      detail: 'Email confirmed. Phone not confirmed yet.',
    });
    expect(half.line).toBe('0 of 2 steps done');
    const all = ready(compliancePageFixture({ orgVerified: true }));
    expect(all.line).toBe('2 of 2 steps done');
  });

  it('says the listing could not be checked instead of calling it not started', () => {
    const base = compliancePageFixture();
    const withListing = (read: ReturnType<typeof readOf>) =>
      ready({ ...base, mapPresence: null, reads: { ...base.reads, listing: read } });
    expect(withListing(readOf(false, 'Network down')).steps[2]).toMatchObject({
      state: 'unknown',
      detail: 'Could not check the public listing.',
    });
    expect(withListing(readOf(true, null)).steps[2].state).toBe('unknown');
    expect(withListing(readOf(false, null)).steps[2].state).toBe('optional');
  });

  it('builds ChecklistModel preserving required denominator, listing unknown states, and summary privacy', () => {
    const base = compliancePageFixture({ mapPresence: null });
    const full = verificationChecklistModel(base, { visibility: 'full' });
    expect(full.done).toBe(1);
    expect(full.total).toBe(2);
    expect(full.action).toEqual({ label: 'Review verification' });
    expect(full.items).toEqual([
      {
        id: 'identity',
        title: 'Your identity',
        detail: 'Email and phone confirmed.',
        state: 'done',
      },
      {
        id: 'organization',
        title: '501(c)(3) status',
        detail: 'Confirm 501(c)(3) status from IRS records for this EIN.',
        state: 'todo',
      },
      {
        id: 'listing',
        title: 'Public map listing',
        detail: 'Optional. Puts the organization on the public map.',
        state: 'todo',
        status: { label: 'Optional', tone: 'quiet' },
      },
    ]);

    const loadingListing = verificationChecklistModel(
      { ...base, reads: { ...base.reads, listing: readOf(true, null) } },
      { visibility: 'full' },
    );
    expect(loadingListing.items[2]).toMatchObject({
      id: 'listing',
      state: 'todo',
      status: { label: 'Checking', tone: 'quiet' },
    });

    const failedListing = verificationChecklistModel(
      { ...base, reads: { ...base.reads, listing: readOf(false, 'Timeout') } },
      { visibility: 'full' },
    );
    expect(failedListing.items[2]).toMatchObject({
      id: 'listing',
      state: 'blocked',
      status: { label: 'Unchecked', tone: 'warn' },
    });

    const summary = verificationChecklistModel(base, { visibility: 'summary' });
    expect(summary).toEqual({
      done: 1,
      total: 2,
      items: [],
      zeroLine: 'No verification steps on record.',
    });

    expect(
      verificationChecklistModel(compliancePageFixture({ nonprofitId: null }), {
        visibility: 'full',
      }),
    ).toEqual({
      done: 0,
      total: 0,
      items: [],
      zeroLine: 'No organization is open.',
    });
  });
});
