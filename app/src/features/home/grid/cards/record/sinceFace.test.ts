import { describe, expect, it } from 'vitest';
import type { OrgActivityRow } from '@api';
import { homePageFixture } from '../../data/homePageFixture';
import { sinceFace, workspaceLabelForActivity } from './sinceFace';

const NOW = new Date(2026, 10, 10, 14, 0);

function row(
  id: string,
  occurredAt: string,
  actionName: string,
  fullName: string | null = null,
  targetType: string | null = null,
): OrgActivityRow {
  const isAgent = fullName === null;
  return {
    id,
    source: isAgent ? 'governance' : 'audit',
    occurredAt,
    actionName,
    targetType,
    targetId: `t-${id}`,
    status: 'completed',
    capabilityKey: null,
    actor: isAgent
      ? null
      : { profileId: 'p-1', teamMemberId: 'tm-1', fullName, avatarUrl: null, role: 'staff' },
    isAgent,
  };
}

describe('sinceFace', () => {
  it('returns loading and failed states before reading rows, never masking a failed read as empty', () => {
    const loading = homePageFixture({
      reads: { ...homePageFixture().reads, activity: { state: 'loading', error: null } },
    });
    expect(sinceFace(loading, 'large', NOW)).toEqual({ state: 'loading' });
    expect(sinceFace(homePageFixture({ lastVisit: { state: 'loading' } }), 'large', NOW)).toEqual({
      state: 'loading',
    });

    const actFailed = homePageFixture({
      reads: { ...homePageFixture().reads, activity: { state: 'failed', error: 'boom' } },
    });
    expect(sinceFace(actFailed, 'large', NOW)).toEqual({
      state: 'failed',
      sentence: 'Could not load recent activity.',
    });
    expect(
      sinceFace(homePageFixture({ lastVisit: { state: 'failed', error: 'boom' } }), 'large', NOW),
    ).toEqual({ state: 'failed', sentence: 'Could not load when you last looked.' });
  });

  it('is empty when the workspace has no recorded activity yet', () => {
    expect(sinceFace(homePageFixture(), 'large', NOW)).toEqual({
      state: 'empty',
      sentence: 'Gifts, grant moves, team changes, and other recorded work show up here.',
    });
  });

  it('cuts the feed at lastVisit.at on a returning visit and scales from tall to large', () => {
    const rows = [
      row('r1', new Date(2026, 10, 10, 11, 15).toISOString(), 'phil.draft_grant', null, 'grant'),
      row('r2', new Date(2026, 10, 10, 9, 5).toISOString(), 'donor_updated', 'Maya Lin', 'donor'),
      row('r3', new Date(2026, 10, 9, 20, 0).toISOString(), 'phil.sort_charge'),
      row('r4', new Date(2026, 10, 9, 18, 30).toISOString(), 'phil.send_receipt'),
      row('r5', new Date(2026, 10, 8, 12, 0).toISOString(), 'older_before_visit'),
    ];
    const data = homePageFixture({
      activity: { rows, hasOlder: false },
      lastVisit: { state: 'ready', at: new Date(2026, 10, 9, 17, 40).toISOString() },
    });

    const tall = sinceFace(data, 'tall', NOW);
    expect(tall.state).toBe('ready');
    if (tall.state !== 'ready') return;
    expect(tall.figure).toEqual({ value: 4, unit: 'changes' });
    expect(tall.line).toBe('3 by Phil · 1 by a teammate');
    expect(tall.sinceLabel).toMatch(/^Since yesterday at 5:40\s*PM$/);
    expect(tall.rows).toHaveLength(3);
    expect(tall.hiddenCount).toBe(1);
    expect([tall.rows[0].title, tall.rows[1].title]).toEqual([
      'Phil drafted a grant application',
      'Maya Lin updated a donor record',
    ]);
    expect(tall.rows[0].at).toBe(rows[0].occurredAt);
    expect(tall.notes).toEqual([]);

    const large = sinceFace(data, 'large', NOW);
    if (large.state !== 'ready') return;
    expect(large.rows).toHaveLength(4);
    expect(large.hiddenCount).toBe(0);
    expect(large.notes).toEqual(['From the workspace governance and audit feed.']);
  });

  it('handles zero changes since visit, a first visit, and a 50-row page cap honestly', () => {
    const rows = [row('r1', new Date(2026, 10, 9, 15, 0).toISOString(), 'phil.check_deadlines')];
    const zeroChanges = homePageFixture({
      activity: { rows, hasOlder: false },
      lastVisit: { state: 'ready', at: new Date(2026, 10, 10, 10, 0).toISOString() },
    });
    expect(sinceFace(zeroChanges, 'large', NOW)).toMatchObject({
      state: 'ready',
      figure: { value: 0, unit: 'changes' },
      line: 'Nothing has changed since you last looked.',
    });

    const firstVisit = homePageFixture({
      activity: { rows, hasOlder: false },
      lastVisit: { state: 'ready', at: null },
    });
    expect(sinceFace(firstVisit, 'tall', NOW)).toMatchObject({
      state: 'ready',
      figure: { value: 1, unit: 'recent update' },
      line: 'Your first visit here. Future visits count from now.',
      sinceLabel: null,
    });

    const absentCapped = homePageFixture({
      activity: { rows, hasOlder: true },
      lastVisit: { state: 'absent' },
    });
    expect(sinceFace(absentCapped, 'tall', NOW)).toMatchObject({
      state: 'ready',
      figure: { value: 1, unit: 'or more recent updates' },
      notes: ['More activity sits past the newest 50 items in the feed.'],
    });
  });

  it('uses plain-language phrases without raw codes, underscores, dots, or parentheticals', () => {
    const rows = [
      row(
        'e1',
        new Date(2026, 10, 10, 12, 0).toISOString(),
        'program.status_changed',
        null,
        'program',
      ),
      row(
        'e2',
        new Date(2026, 10, 10, 11, 50).toISOString(),
        'grant_application.submitted',
        'Eliot',
        'grant_application',
      ),
      row(
        'e3',
        new Date(2026, 10, 10, 11, 40).toISOString(),
        'phil_work_item.executed',
        null,
        'phil_work_item',
      ),
      row(
        'e4',
        new Date(2026, 10, 10, 11, 30).toISOString(),
        'donation.created',
        'Eliot',
        'donation',
      ),
      row(
        'e5',
        new Date(2026, 10, 10, 11, 20).toISOString(),
        'work_item_approve',
        'Eliot',
        'work_item',
      ),
      row('e6', new Date(2026, 10, 10, 11, 10).toISOString(), 'donor_archived', 'Eliot', 'donor'),
      row('e7', new Date(2026, 10, 10, 11, 0).toISOString(), '', 'Eliot', 'grant_application'),
    ];
    const data = homePageFixture({
      activity: { rows, hasOlder: false },
      lastVisit: { state: 'ready', at: null },
    });
    const res = sinceFace(data, 'large', NOW);
    expect(res.state).toBe('ready');
    if (res.state !== 'ready') return;
    expect(res.allRows.map((r) => r.title)).toEqual([
      'Phil updated a program status',
      'Eliot submitted a grant application',
      'Phil completed a task',
      'Eliot recorded a gift',
      'Eliot approved a Phil draft',
      'Eliot archived a donor record',
      'Eliot updated a grant application',
    ]);
    for (const r of res.allRows) {
      expect(r.title).not.toMatch(/[_()]/);
    }
    expect(workspaceLabelForActivity(rows[0], res.allRows[0].title)).toBe('Programs');
    expect(workspaceLabelForActivity(rows[1], res.allRows[1].title)).toBe('Grants');
    expect(workspaceLabelForActivity(rows[3], res.allRows[3].title)).toBe('Donors');
  });

  it('strips :id suffixes, splits slash and em-dash delimiters, and falls back to targetLabel for bare verbs', () => {
    const rows = [
      row('c1', new Date(2026, 10, 10, 12, 0).toISOString(), 'phil.approve_work_item:w-1'),
      row(
        'c2',
        new Date(2026, 10, 10, 11, 50).toISOString(),
        'grant_application:123e4567-e89b-12d3-a456-426614174000',
      ),
      row('c3', new Date(2026, 10, 10, 11, 40).toISOString(), 'donor/updated'),
      row('c4', new Date(2026, 10, 10, 11, 30).toISOString(), 'phil.check\u2014deadlines'),
      row('c5', new Date(2026, 10, 10, 11, 20).toISOString(), 'create', null, 'grant'),
    ];
    const data = homePageFixture({
      activity: { rows, hasOlder: false },
      lastVisit: { state: 'ready', at: null },
    });
    const res = sinceFace(data, 'large', NOW);
    expect(res.state).toBe('ready');
    if (res.state !== 'ready') return;
    expect(res.allRows.map((r) => r.title)).toEqual([
      'Phil approved a Phil draft',
      'Phil grant application',
      'Phil updated a donor record',
      'Phil checked deadlines',
      'Phil created a grant application',
    ]);
    for (const r of res.allRows) {
      expect(r.title).not.toMatch(/[:/_()\u2014]/);
      expect(r.title).not.toContain('123e4567');
      expect(r.title).not.toContain('w 1');
    }
  });

  it('handles colon-namespaced, multi-colon, bare prefix, and leading-colon actions cleanly', () => {
    const rows = [
      row('m1', new Date(2026, 10, 10, 12, 0).toISOString(), 'phil:'),
      row('m2', new Date(2026, 10, 10, 11, 55).toISOString(), 'phil:approve_work_item:w-1'),
      row('m3', new Date(2026, 10, 10, 11, 50).toISOString(), 'system:entity_merged:123'),
      row('m4', new Date(2026, 10, 10, 11, 45).toISOString(), 'grant:submitted'),
      row('m5', new Date(2026, 10, 10, 11, 40).toISOString(), 'a:b:c'),
      row('m6', new Date(2026, 10, 10, 11, 35).toISOString(), ':only-id'),
      row('m7', new Date(2026, 10, 10, 11, 30).toISOString(), ':only-id', null, 'grant'),
      row('m8', new Date(2026, 10, 10, 11, 25).toISOString(), 'phil:draft_grant:w-1'),
    ];
    const data = homePageFixture({
      activity: { rows, hasOlder: false },
      lastVisit: { state: 'ready', at: null },
    });
    const res = sinceFace(data, 'large', NOW);
    expect(res.state).toBe('ready');
    if (res.state !== 'ready') return;
    expect(res.allRows.map((r) => r.title)).toEqual([
      'Phil recorded an update',
      'Phil approved a Phil draft',
      'Phil entity merged',
      'Phil submitted a grant application',
      'Phil a b c',
      'Phil recorded an update',
      'Phil updated a grant application',
      'Phil drafted a grant application',
    ]);
    for (const r of res.allRows) {
      expect(r.title).not.toMatch(/[:/_()\u2014]/);
      expect(r.title).not.toContain('w 1');
      expect(r.title).not.toContain('123');
      expect(r.title).not.toContain('only-id');
      expect(r.title).not.toBe('Phil phil');
      expect(r.title).not.toBe('Phil system');
    }
  });
});
