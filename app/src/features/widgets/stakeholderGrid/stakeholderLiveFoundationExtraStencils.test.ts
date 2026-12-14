import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { EMPTY_FOUNDATION_GMS_BUNDLE } from './foundationLiveProjections';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import { buildFoundationExtraPayload } from './stakeholderLiveFoundationExtraStencils';

describe('buildFoundationExtraPayload', () => {
  const allCards = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms
    .concat(STAKEHOLDER_CARD_CATALOG.foundation.moreRooms)
    .flatMap((r) => r.cards);
  const pick = (key: string) => allCards.find((c) => c.key === key)!;

  it('builds chart, calendar, donut, and actions payloads for foundation extra cards', () => {
    const bundle = {
      ...EMPTY_FOUNDATION_GMS_BUNDLE,
      budgetLines: [
        { categoryLabel: 'Staffing', approvedCents: 100000, actualOrProposedCents: 112000 },
      ],
      tranches: [
        {
          id: 'tr-1',
          award_id: 'aw-1',
          foundation_principal_id: 'fnd-1',
          nonprofit_id: 'np-1',
          tenant_id: 'fnd-1',
          tranche_number: 1,
          amount_cents: 5000000,
          scheduled_date: '2026-12-15',
          milestone_clause: 'Q4 report',
          status: 'ready_for_release' as const,
          released_at: null,
          wire_reference: null,
          approved_by: null,
          created_at: '2026-12-01T00:00:00.000Z',
          updated_at: '2026-12-08T00:00:00.000Z',
          deleted_at: null,
        },
      ],
    };

    for (const [key, expectedKind] of [
      ['fnd-clause-variance-guard', 'chart'],
      ['fnd-wire-disbursement-log', 'calendar'],
      ['fnd-990pf-payout-schedule', 'chart'],
      ['needs-you', 'actions'],
    ] as const) {
      const card = pick(key);
      const resolved = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
      const out = buildFoundationExtraPayload(card, bundle, resolved);
      expect(out?.payload.kind).toBe(expectedKind);
    }

    const other = pick('portfolio-overview');
    expect(
      buildFoundationExtraPayload(
        other,
        bundle,
        deriveStakeholderCardData(other, EMPTY_STAKEHOLDER_BUNDLE),
      ),
    ).toBeNull();
  });
});
