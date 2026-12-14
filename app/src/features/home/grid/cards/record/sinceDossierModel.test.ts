import { describe, expect, it } from 'vitest';
import type { OrgActivityRow } from '@api';
import {
  TAB_FOR_DISCIPLINE,
  buildSinceDailyDigestDraft,
  buildSinceDossierDetail,
  buildSinceFollowUpDraft,
  classifySinceRow,
  formatSinceBadge,
  isGiftOrDonorChange,
} from './sinceDossierModel';
import type { SinceRow } from './sinceFace';

function makeRow(overrides: Partial<SinceRow> = {}): SinceRow {
  return {
    id: 'r-1',
    title: 'Dana Cole recorded a gift',
    when: '10:00 AM',
    at: '2026-11-10T18:00:00.000Z',
    isAgent: false,
    actorName: 'Dana Cole',
    avatarUrl: null,
    actorRole: 'staff',
    agentName: null,
    teamImpact: 'Updates giving record and donor stewardship',
    disciplineKey: 'donors',
    disciplineLabel: 'Donors',
    disciplineColor: '#123456',
    status: 'completed',
    ...overrides,
  };
}

function makeRaw(overrides: Partial<OrgActivityRow> = {}): OrgActivityRow {
  return {
    id: 'r-1',
    source: 'audit',
    occurredAt: '2026-11-10T18:00:00.000Z',
    actionName: 'donation.created',
    targetType: 'donation',
    targetId: 'd-1',
    status: 'completed',
    capabilityKey: null,
    actor: null,
    isAgent: false,
    ...overrides,
  };
}

describe('sinceDossierModel', () => {
  it('classifies money, programs, filings, and uncategorized rows', () => {
    expect(classifySinceRow(makeRow({ disciplineKey: 'donors' }), makeRaw())).toBe('money');
    expect(classifySinceRow(makeRow({ disciplineKey: 'finances' }), makeRaw())).toBe('money');
    expect(classifySinceRow(makeRow({ disciplineKey: 'programs' }), makeRaw())).toBe('programs');
    expect(classifySinceRow(makeRow({ disciplineKey: 'volunteers' }), makeRaw())).toBe('programs');
    expect(classifySinceRow(makeRow({ disciplineKey: 'grants' }), makeRaw())).toBe('filings');
    expect(
      classifySinceRow(
        makeRow({ disciplineKey: 'workspace', title: 'Filed 990 compliance report' }),
        makeRaw({ actionName: 'filing.submitted' }),
      ),
    ).toBe('filings');
    expect(
      classifySinceRow(
        makeRow({ disciplineKey: 'team', title: 'Updated a team role' }),
        makeRaw({ actionName: 'team.role_changed', targetType: 'team_member' }),
      ),
    ).toBeNull();
  });

  it('formats compact badges from reviewed state, recorded amounts, status, or discipline', () => {
    const row = makeRow();
    expect(formatSinceBadge(row, makeRaw({ details: { amount: 1500 } }), true)).toBe('Reviewed');
    expect(formatSinceBadge(row, makeRaw({ details: { amount: 1500 } }), false)).toBe('$1,500');
    expect(formatSinceBadge(makeRow({ status: 'needs_approval' }), makeRaw(), false)).toBe(
      'Needs review',
    );
    expect(formatSinceBadge(row, makeRaw(), false)).toBe('Donors');
  });

  it('builds feed and sources detail views with 4 provenance pairs and actions', () => {
    const row = makeRow({ agentName: 'Phil', status: 'pending' });
    const raw = makeRaw({ source: 'governance', targetType: 'donor' });

    const feedDetail = buildSinceDossierDetail(row, raw, 'feed', false);
    expect(feedDetail.eyebrow).toBe('PROVENANCE & RECORD TIE-OUT');
    expect(feedDetail.pairs).toHaveLength(4);
    expect(feedDetail.pairs[0].value).toBe('Governance ledger');
    expect(feedDetail.pairs[1].value).toBe('Donors · donor');
    expect(feedDetail.pairs[3].value).toBe('Review and sign off in Donors');
    expect(feedDetail.actions.map((a) => a.label)).toEqual([
      'Open Donors record',
      'Draft thank-you',
      'Mark reviewed',
    ]);

    const sourcesDetail = buildSinceDossierDetail(
      makeRow({ at: 'invalid-date', when: 'Yesterday', status: null }),
      undefined,
      'sources',
      true,
    );
    expect(sourcesDetail.eyebrow).toBe('SOURCE & ACTOR TIE-OUT');
    expect(sourcesDetail.pairs[0].value).toBe('Dana Cole (staff)');
    expect(sourcesDetail.pairs[1].value).toBe('Workspace record');
    expect(sourcesDetail.pairs[2].value).toBe('Recorded · Reviewed');
    expect(sourcesDetail.actions[2]).toMatchObject({ label: 'Reviewed', tone: 'quiet' });
  });

  it('builds grounded follow-up and daily digest Side Portal drafts', () => {
    const giftRow = makeRow();
    expect(isGiftOrDonorChange(giftRow, makeRaw())).toBe(true);
    const thankYou = buildSinceFollowUpDraft(giftRow, makeRaw());
    expect(thankYou.stewardshipKind).toBe('thank_you');
    expect(thankYou.fallbackBody).toContain('Thank you sincerely');

    const opsRow = makeRow({
      id: 'r-2',
      title: 'Added a program',
      disciplineKey: 'programs',
      disciplineLabel: 'Programs',
    });
    const followUp = buildSinceFollowUpDraft(
      opsRow,
      makeRaw({ actionName: 'program.created', targetType: null }),
    );
    expect(followUp.stewardshipKind).toBe('check_in');
    expect(followUp.fallbackBody).toContain('Following up on the recent workspace update');

    const emptyDigest = buildSinceDailyDigestDraft('np-1', [], 'Yesterday to now', {
      money: 0,
      programs: 0,
      filings: 0,
    });
    expect(emptyDigest.fallbackBody).toContain('No workspace changes were recorded');
  });

  it('routes volunteers discipline to team and workspace discipline to home:phil (zero dead tabs)', () => {
    expect(TAB_FOR_DISCIPLINE.volunteers).toBe('team');
    expect(TAB_FOR_DISCIPLINE.workspace).toBe('home:phil');
  });
});
