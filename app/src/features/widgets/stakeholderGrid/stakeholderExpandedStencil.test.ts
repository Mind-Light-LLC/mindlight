import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG, findStakeholderRoom } from '@api';
import type { ExpandedStencilContext } from '../grid/stencils/expanded/expandedTypes';
import { cardSize, defineCard } from '../grid/cardSizes';
import { deriveStakeholderCardData, EMPTY_STAKEHOLDER_BUNDLE } from './stakeholderCardProjections';
import {
  buildStakeholderActionQueueModel,
  createStakeholderExpandedStencil,
} from './stakeholderExpandedStencil';

function makeContext(visibility: 'full' | 'summary' = 'full'): ExpandedStencilContext {
  return {
    card: defineCard({
      key: 'stakeholder-test-card',
      title: 'Test Card',
      page: 'grants',
      group: 'programs',
      hasSummaryFace: true,
      size: { min: cardSize(1, 1), max: cardSize(4, 2), defaultSize: cardSize(2, 1) },
    }),
    page: 'grants',
    visibility,
    collapse: vi.fn(),
    open: vi.fn(),
  };
}

describe('stakeholderExpandedStencil', () => {
  it('maps Foundation cards onto an action-queue model with zero internal table names', () => {
    const card = STAKEHOLDER_CARD_CATALOG.foundation.primaryRooms[0].cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onAskPhil = vi.fn();

    const model = buildStakeholderActionQueueModel({
      card,
      data,
      context: makeContext('full'),
      domainActions: [],
      labelContext: {
        principalKind: 'foundation',
        principalId: null,
        workspaceScopeId: null,
        targetNonprofitId: null,
        orgName: 'Bay Area Civic Foundation',
        card,
        data,
        formValues: {},
      },
      onTriggerAction: vi.fn(),
      onAskPhil,
    });

    expect(model.kpis.length).toBe(3);
    expect(model.zeroLine).toBe(card.emptyState.sentence);
    expect(model.headerActions?.some((a) => a.id === 'ask-phil')).toBe(true);
    expect(JSON.stringify(model)).not.toContain(card.lineage.tables[0]);

    model.handlers?.onAction?.({ actionId: 'ask-phil' });
    expect(onAskPhil).toHaveBeenCalledWith(card);
  });

  it('redacts row details and write actions when visibility is summary on Corporate cards', () => {
    const card = findStakeholderRoom('corporate', 'volunteering')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onAskPhil = vi.fn();
    const stencil = createStakeholderExpandedStencil({
      card,
      data,
      domainActions: [],
      labelContext: {
        principalKind: 'corporate',
        principalId: null,
        workspaceScopeId: null,
        targetNonprofitId: null,
        orgName: 'Acme Cloud',
        card,
        data,
        formValues: {},
      },
      onTriggerAction: vi.fn(),
      onAskPhil,
    });

    expect(stencil.kind).toBe('action-queue');
    const summaryModel = stencil.useModel(makeContext('summary'));
    expect(summaryModel.rows).toEqual([]);
    expect(summaryModel.headerActions).toEqual([]);
  });
});
