import { describe, expect, it } from 'vitest';
import type { OrgActivityRow } from '@api';
import {
  actorAndAgentForRow,
  buildSincePhilBrief,
  buildSinceSplit,
  disciplineForActivity,
  isInternalTelemetryActivity,
  teamImpactForRow,
} from './sinceBriefModel';

function makeRow(overrides: Partial<OrgActivityRow> = {}): OrgActivityRow {
  return {
    id: 'row-1',
    source: 'governance',
    occurredAt: '2026-12-08T10:15:00Z',
    actionName: 'phil.draft_grant',
    targetType: 'grant_application',
    targetId: 'g-1',
    status: 'completed',
    capabilityKey: 'draft_grant_answer',
    actor: {
      profileId: 'p-1',
      teamMemberId: 'tm-1',
      fullName: 'Maya Lin',
      avatarUrl: 'https://mindlight.studio/avatars/maya.png',
      role: 'grants_lead',
    },
    isAgent: false,
    ...overrides,
  };
}

describe('sinceBriefModel', () => {
  it('filters out internal Phil v3 turn and memory turn capture telemetry rows', () => {
    expect(isInternalTelemetryActivity(makeRow({ actionName: 'phil.v3.turn' }))).toBe(true);
    expect(
      isInternalTelemetryActivity(
        makeRow({ actionName: 'Phil memory turn capture', targetType: 'phil_memory_entries' }),
      ),
    ).toBe(true);
    expect(isInternalTelemetryActivity(makeRow({ actionName: 'phil.draft_grant' }))).toBe(false);
    expect(isInternalTelemetryActivity(makeRow({ actionName: 'donation.created' }))).toBe(false);
  });

  it('maps workspace activities to canonical discipline accents and labels', () => {
    expect(disciplineForActivity(makeRow({ actionName: 'phil.draft_grant' })).label).toBe('Grants');
    expect(
      disciplineForActivity(
        makeRow({ actionName: 'donation.created', targetType: 'donation', capabilityKey: null }),
      ).label,
    ).toBe('Donors');
    expect(
      disciplineForActivity(
        makeRow({ actionName: 'phil.sort_charge', targetType: 'invoice', capabilityKey: null }),
      ).label,
    ).toBe('Finances');
    expect(
      disciplineForActivity(
        makeRow({
          actionName: 'volunteer.shift_confirmed',
          targetType: null,
          capabilityKey: null,
        }),
      ).label,
    ).toBe('Volunteers');
  });

  it('pairs staff or volunteer actors with the assisting agent (Phil, Phil SMS, Scout)', () => {
    const mayaWithPhil = actorAndAgentForRow(makeRow());
    expect(mayaWithPhil).toEqual({
      actorName: 'Maya Lin',
      avatarUrl: 'https://mindlight.studio/avatars/maya.png',
      actorRole: 'grants_lead',
      agentName: 'Phil',
      isAgent: false,
    });

    const volunteerSms = actorAndAgentForRow(
      makeRow({
        actionName: 'sms.channel_turn',
        capabilityKey: 'volunteer_checkin_by_text',
        actor: {
          profileId: 'p-2',
          teamMemberId: 'tm-2',
          fullName: 'Carlos Rivera',
          avatarUrl: null,
          role: 'volunteer',
        },
      }),
    );
    expect(volunteerSms.actorName).toBe('Carlos Rivera');
    expect(volunteerSms.agentName).toBe('Phil SMS');

    const scoutAuto = actorAndAgentForRow(
      makeRow({ actor: null, isAgent: true, actorKind: 'system:scout', actionName: 'org.matched' }),
    );
    expect(scoutAuto.actorName).toBe('Scout');
    expect(scoutAuto.isAgent).toBe(true);
  });

  it('builds grounded team impact lines and deterministic Phil brief with discipline split', () => {
    const pendingGrant = makeRow({ status: 'pending' });
    const discGrant = disciplineForActivity(pendingGrant);
    expect(teamImpactForRow(pendingGrant, discGrant)).toBe(
      'Waiting for Executive Director review and sign-off',
    );

    const giftRow = makeRow({
      source: 'trail',
      actionName: 'donation.created',
      targetType: 'donation',
      capabilityKey: null,
      status: null,
      details: { amount: 5000 },
    });
    const discDonor = disciplineForActivity(giftRow);
    expect(teamImpactForRow(giftRow, discDonor)).toBe('Records $5,000 on Donors for stewardship');

    const split = buildSinceSplit([
      {
        disciplineKey: discGrant.key,
        disciplineLabel: discGrant.label,
        disciplineColor: discGrant.color,
      },
      {
        disciplineKey: discDonor.key,
        disciplineLabel: discDonor.label,
        disciplineColor: discDonor.color,
      },
    ]);
    expect(split).toHaveLength(2);

    const brief = buildSincePhilBrief(
      [
        { actorName: 'Maya Lin', isAgent: false, status: 'pending' },
        { actorName: 'Phil', isAgent: true, status: 'completed' },
      ],
      split,
      1,
    );
    expect(brief).toBe(
      '2 updates by Maya Lin and Phil across Grants and Donors · 1 item awaits your sign-off.',
    );
  });
});
