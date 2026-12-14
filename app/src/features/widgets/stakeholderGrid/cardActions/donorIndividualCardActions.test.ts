import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  corporateCsrLiveApi,
  roomsForStakeholder,
  stakeholderPrincipalsApi,
  stakeholderWorkspacesApi,
  volunteerEnquiryApi,
  type CorporateMatchRequestRow,
  type StakeholderCardDefinition,
} from '@api';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from '../stakeholderCardProjections';
import { resolveActionsForCard } from './cardActionRegistry';
import type { CardActionExecutionContext } from './cardActionTypes';
import { DONOR_INDIVIDUAL_CARD_ACTIONS } from './donorIndividualCardActions';

const EM_DASH = '\u2014';

function buildDonorContext(
  card: StakeholderCardDefinition,
  overrides?: Partial<CardActionExecutionContext>,
): CardActionExecutionContext {
  return {
    principalKind: 'donor',
    principalId: 'prin-donor-maya',
    workspaceScopeId: 'mind-light-test-nonprofit:preview:donor',
    targetNonprofitId: 'mind-light-test-nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    card,
    data: deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE),
    formValues: {},
    latestRecordUpdatedAtIso: '2026-12-11T09:00:00.000Z',
    ...overrides,
  };
}

function findDonorCard(cardKey: string): StakeholderCardDefinition {
  const rooms = roomsForStakeholder('donor').filter((r) => r.key !== 'settings');
  for (const room of rooms) {
    const match = room.cards.find((c) => c.key === cardKey);
    if (match) return match;
  }
  throw new Error(`Donor card not found: ${cardKey}`);
}

describe('DONOR_INDIVIDUAL_CARD_ACTIONS', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves an explicit non-fallback action spec for all 18 cards across all 5 Donor & Volunteer tabs', async () => {
    const rooms = roomsForStakeholder('donor').filter((r) => r.key !== 'settings');
    expect(rooms.map((r) => r.key)).toEqual([
      'home',
      'volunteering',
      'tax-receipts',
      'impact-updates',
      'wallet-pass',
    ]);

    const registeredIds = new Set(DONOR_INDIVIDUAL_CARD_ACTIONS.map((s) => s.id));
    let cardSlotsChecked = 0;

    for (const room of rooms) {
      for (const card of room.cards) {
        cardSlotsChecked += 1;
        const actions = resolveActionsForCard('donor', card);
        expect(actions.length).toBeGreaterThan(0);

        const spec = actions[0];
        expect(spec.id.startsWith('record-entry-')).toBe(false);
        expect(registeredIds.has(spec.id)).toBe(true);
        expect(spec.disciplines).toEqual(['donor']);

        const ctx = buildDonorContext(card);
        const label = spec.buttonLabel(ctx);
        expect(label.length).toBeGreaterThan(4);
        expect(label).not.toContain(EM_DASH);

        const envelope = spec.buildEnvelope(ctx);
        expect(envelope.title.length).toBeGreaterThan(4);
        expect(envelope.subtitle.length).toBeGreaterThan(4);
        expect(envelope.citations.length).toBeGreaterThan(0);
        expect(envelope.beforeDiff.length).toBeGreaterThan(0);
        expect(envelope.afterDiff.length).toBeGreaterThan(0);
        expect(JSON.stringify(envelope)).not.toContain(EM_DASH);

        const res = await spec.execute(ctx);
        expect(res.ok).toBe(true);
        expect(res.summary.length).toBeGreaterThan(6);
        expect(res.summary).not.toContain(EM_DASH);
        expect(res.appendedRow).toBeDefined();
        expect(JSON.stringify(res.appendedRow)).not.toContain(EM_DASH);
      }
    }

    expect(cardSlotsChecked).toBe(18);
  });

  it('enforces Important Task governance on money movement, tax packets, and zero-SMS-YES mobile pairing', () => {
    const gifts = resolveActionsForCard('donor', findDonorCard('my-gifts'))[0];
    expect(gifts.importantTask).toBe('money_movement');
    expect(gifts.requiresReviewModal).toBe(true);

    const match = resolveActionsForCard('donor', findDonorCard('employer-match-trigger'))[0];
    expect(match.importantTask).toBe('money_movement');

    const taxPacket = resolveActionsForCard('donor', findDonorCard('download-tax-receipts'))[0];
    expect(taxPacket.importantTask).toBe('external_publication');

    const imessageCard = findDonorCard('donor-imessage-commands');
    const imessage = resolveActionsForCard('donor', imessageCard)[0];
    expect(imessage.importantTask).toBe('role_or_access_change');
    const env = imessage.buildEnvelope(buildDonorContext(imessageCard));
    expect(env.subtitle.toLowerCase()).toContain('zero sms yes');
  });

  it('dispatches real @api calls with server-backed undo on live Individual scopes', async () => {
    const matchSpy = vi.spyOn(corporateCsrLiveApi, 'submitExternalReceiptMatch').mockResolvedValue({
      data: { requested_match_cents: 75000 } as CorporateMatchRequestRow,
      error: null,
    });
    const wsSpy = vi.spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace').mockResolvedValue({
      id: 'ws-live-donor-1',
      workspaceScopeId: 'prin-donor-maya',
      scopeKind: 'principal',
      slug: 'giving-shifts',
      label: '2026 Giving & Shifts',
      iconName: 'Heart',
      colorId: 'iris',
      sourceMode: 'describe',
      schemaColumns: [],
      provenanceSummary: 'Unified Donor and Volunteer Individual tracker',
      sortOrder: 0,
      createdBy: 'user-1',
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
    });
    const archiveWsSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'archiveCustomWorkspace')
      .mockResolvedValue(undefined);
    const shiftSpy = vi.spyOn(volunteerEnquiryApi, 'submit').mockResolvedValue({
      data: {
        accepted: true,
        enquiryId: 'enq-1',
        organizationName: 'San Lorenzo Family Help Center',
        sentence: 'Received.',
      },
      error: null,
    });
    const hoursSpy = vi
      .spyOn(corporateCsrLiveApi, 'logEmployeeVolunteerHours')
      .mockResolvedValue({ data: { id: 'vol-log-1' } as never, error: null });
    const inviteSpy = vi
      .spyOn(stakeholderPrincipalsApi, 'acceptStakeholderInviteLink')
      .mockResolvedValue({
        data: {
          inviteId: 'inv-1',
          principalId: 'prin-donor-maya',
          grantId: 'grant-1',
          relationshipKind: 'donor_stewardship',
          grantedScopes: ['stewardship'],
          alreadyAccepted: false,
        },
        error: null,
      });

    const matchCard = findDonorCard('employer-match-trigger');
    const matchRes = await resolveActionsForCard('donor', matchCard)[0].execute(
      buildDonorContext(matchCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: {
          corporatePrincipalId: 'prin-corp-real-1',
          giftAmountUsd: '750',
          recipientEin: '94-3218840',
        },
      }),
    );
    expect(matchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        corporatePrincipalId: 'prin-corp-real-1',
        employeeId: 'prin-donor-maya',
        nonprofitId: 'mind-light-test-nonprofit',
      }),
    );
    expect(matchRes.ok).toBe(true);
    expect(matchRes.summary).toContain('$750');
    expect(matchRes.appendedRow?.amountDisplay).toBe('$750');

    const wsCard = findDonorCard('custom-workspaces');
    const wsRes = await resolveActionsForCard('donor', wsCard)[0].execute(
      buildDonorContext(wsCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: { workspaceLabel: '2026 Giving & Shifts' },
      }),
    );
    expect(wsSpy).toHaveBeenCalledTimes(1);
    expect(wsRes.ok).toBe(true);
    expect(wsRes.undo).toBeDefined();
    expect(await wsRes.undo?.()).toEqual({ ok: true });
    expect(archiveWsSpy).toHaveBeenCalledWith('ws-live-donor-1', 'prin-donor-maya');

    const shiftCard = findDonorCard('reserve-volunteer-shift');
    const shiftRes = await resolveActionsForCard('donor', shiftCard)[0].execute(
      buildDonorContext(shiftCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: {
          opportunityId: 'opp-live-sat-1',
          volunteerEmail: 'maya.lin@mindlight.studio',
        },
      }),
    );
    expect(shiftSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'mind-light-test-nonprofit',
        opportunityId: 'opp-live-sat-1',
      }),
    );
    expect(shiftRes.ok).toBe(true);

    const hoursCard = findDonorCard('my-hours');
    const hoursRes = await resolveActionsForCard('donor', hoursCard)[0].execute(
      buildDonorContext(hoursCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: { corporatePrincipalId: 'prin-corp-real-1', hoursLogged: '6' },
      }),
    );
    expect(hoursSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        corporatePrincipalId: 'prin-corp-real-1',
        employeeId: 'prin-donor-maya',
        hoursLogged: 6,
      }),
    );
    expect(hoursRes.ok).toBe(true);
    expect(hoursRes.appendedRow?.amountDisplay).toBe('6 hrs certified');

    const connCard = findDonorCard('connections');
    const connRes = await resolveActionsForCard('donor', connCard)[0].execute(
      buildDonorContext(connCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: { roomName: 'East Bay Food Pantry', inviteToken: 'tok_supporter_123' },
      }),
    );
    expect(inviteSpy).toHaveBeenCalledWith({
      token: 'tok_supporter_123',
      principalId: 'prin-donor-maya',
    });
    expect(connRes.ok).toBe(true);
    expect(connRes.summary).toContain('Joined East Bay Food Pantry');
  });

  it('fails closed on live scopes when required IDs are missing or @api calls error', async () => {
    vi.spyOn(stakeholderPrincipalsApi, 'listMyPrincipalMemberships').mockResolvedValue({
      data: [],
      error: null,
    });
    const matchCard = findDonorCard('employer-match-trigger');
    const missingCorp = await resolveActionsForCard('donor', matchCard)[0].execute(
      buildDonorContext(matchCard, { workspaceScopeId: 'prin-donor-maya' }),
    );
    expect(missingCorp.ok).toBe(false);
    expect(missingCorp.errorMessage).toContain('corporate CSR principal');

    const shiftCard = findDonorCard('reserve-volunteer-shift');
    const missingOpp = await resolveActionsForCard('donor', shiftCard)[0].execute(
      buildDonorContext(shiftCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: { volunteerEmail: 'maya.lin@mindlight.studio' },
      }),
    );
    expect(missingOpp.ok).toBe(false);
    expect(missingOpp.errorMessage).toContain('volunteer shift opportunity');

    vi.spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace').mockRejectedValue(
      new Error('Workspace quota exceeded'),
    );
    const wsCard = findDonorCard('custom-workspaces');
    const wsFail = await resolveActionsForCard('donor', wsCard)[0].execute(
      buildDonorContext(wsCard, { workspaceScopeId: 'prin-donor-maya' }),
    );
    expect(wsFail.ok).toBe(false);
    expect(wsFail.errorMessage).toContain('Workspace quota exceeded');

    vi.spyOn(corporateCsrLiveApi, 'logEmployeeVolunteerHours').mockResolvedValue({
      data: null,
      error: new Error('Employee not on corporate roster'),
    });
    const hoursCard = findDonorCard('my-hours');
    const hoursFail = await resolveActionsForCard('donor', hoursCard)[0].execute(
      buildDonorContext(hoursCard, {
        workspaceScopeId: 'prin-donor-maya',
        formValues: { corporatePrincipalId: 'prin-corp-real-1', hoursLogged: '4' },
      }),
    );
    expect(hoursFail.ok).toBe(false);
    expect(hoursFail.errorMessage).toContain('Employee not on corporate roster');
  });
});
