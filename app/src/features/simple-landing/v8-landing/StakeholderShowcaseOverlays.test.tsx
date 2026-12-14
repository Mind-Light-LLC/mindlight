import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { ShowcaseCardPopupModal } from './StakeholderShowcaseOverlays';
import { STAKEHOLDER_SHOWCASE_TABS, getShowcaseMetric } from './stakeholderShowcaseData';

describe('StakeholderShowcaseOverlays', () => {
  it('renders card popup modal with workbench table and Phil staged preview', () => {
    const card = STAKEHOLDER_CARD_CATALOG.board.primaryRooms[0].cards[0];
    const metric = getShowcaseMetric('board', card);

    render(
      <ShowcaseCardPopupModal
        card={card}
        metric={metric}
        roleTab={STAKEHOLDER_SHOWCASE_TABS[1]}
        approved={false}
        onApprove={vi.fn()}
        onAskPhil={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByTestId('showcase-card-popup')).toBeInTheDocument();
    expect(screen.getByTestId('showcase-phil-staged-preview')).toBeInTheDocument();
  });
});
