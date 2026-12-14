import { describe, expect, it } from 'vitest';
import { findStakeholderRoom } from '@api';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import {
  latestIsoOrNull,
  latestIsoTimestamp,
  resolveCorporateEmptyState,
  resolveFoundationEmptyState,
  resolveHonestLiveCardState,
} from './stakeholderLiveStateResolver';

describe('stakeholderLiveStateResolver', () => {
  it('picks the newest valid ISO timestamp or falls back when candidates are missing', () => {
    expect(latestIsoOrNull([undefined, null, 'bad-date'])).toBeNull();
    expect(latestIsoOrNull(['invalid', null, '2026-11-20T00:00:00Z', '2026-12-03T12:00:00Z'])).toBe(
      '2026-12-03T12:00:00Z',
    );
    expect(
      latestIsoTimestamp(
        ['invalid', null, '2026-11-20T00:00:00Z', '2026-12-03T12:00:00Z'],
        '2026-12-07T00:00:00Z',
      ),
    ).toBe('2026-12-03T12:00:00Z');
    expect(latestIsoTimestamp([undefined, null, 'bad-date'], '2026-12-07T00:00:00Z')).toBe(
      '2026-12-07T00:00:00Z',
    );
  });

  it('distinguishes not-connected integration doors from zero-record empty doors', () => {
    const slackCard = findStakeholderRoom('corporate', 'channels')!.cards.find(
      (c) => c.key === 'corp-slack-bot-feed',
    )!;
    const baseEmpty = deriveStakeholderCardData(slackCard, EMPTY_STAKEHOLDER_BUNDLE);
    const notConnected = resolveHonestLiveCardState(slackCard, EMPTY_STAKEHOLDER_BUNDLE, baseEmpty);
    expect(notConnected.cardState).toBe('not-connected');
    expect(notConnected.notConnectedSource).toBe('Slack workspace integration');

    const drawdownsCard = findStakeholderRoom('foundation', 'drawdowns')!.cards.find(
      (c) => c.key === 'verify-drawdowns',
    )!;
    const bareDrawdown = deriveStakeholderCardData(drawdownsCard, EMPTY_STAKEHOLDER_BUNDLE);
    expect(bareDrawdown.cardState).toBeUndefined();

    const connectedDrawdown = resolveHonestLiveCardState(
      drawdownsCard,
      { ...EMPTY_STAKEHOLDER_BUNDLE, foundationGms: EMPTY_FOUNDATION_GMS_BUNDLE },
      bareDrawdown,
    );
    expect(connectedDrawdown.cardState).toBe('empty');

    const fndPortfolio = findStakeholderRoom('foundation', 'home')!.cards.find(
      (c) => c.key === 'portfolio-overview',
    )!;
    const fndResolved = resolveFoundationEmptyState(fndPortfolio, EMPTY_FOUNDATION_GMS_BUNDLE, {
      ...bareDrawdown,
      isEmpty: true,
    });
    expect(fndResolved.cardState).toBe('not-connected');

    const corpEmpty = resolveCorporateEmptyState(
      'corp-mcp-agent-policy',
      {
        corporateName: 'Acme',
        fiscalYear: 2026,
        policy: null,
        employees: [],
        matchRequests: [],
        payoutBatches: [],
        volunteerLogs: [],
        shiftHolds: [],
      },
      { ...bareDrawdown, isEmpty: true },
    );
    expect(corpEmpty.cardState).toBe('not-connected');

    const preservedNotConnected = resolveHonestLiveCardState(
      fndPortfolio,
      {
        ...EMPTY_STAKEHOLDER_BUNDLE,
        bilateralGrants: [
          {
            id: 'g-1',
            grantorNonprofitId: 'np-1',
            granteePrincipalId: 'fnd-1',
            relationshipKind: 'foundation_grantee_room',
            status: 'active',
            grantedScopes: ['financials:summary'],
            createdBy: null,
            createdAt: '2026-11-01T00:00:00Z',
            expiresAt: null,
          },
        ],
      },
      {
        ...bareDrawdown,
        isEmpty: true,
        cardState: 'not-connected',
        notConnectedSource: 'Connected grantee rooms',
      },
    );
    expect(preservedNotConnected.cardState).toBe('not-connected');
    expect(preservedNotConnected.notConnectedSource).toBe('Connected grantee rooms');
  });
});
