import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import { ShowcaseSvgChart, StakeholderShowcaseRail } from './StakeholderShowcaseParts';
import { SHOWCASE_ROLE_PROFILES, getShowcaseMetric } from './stakeholderShowcaseData';

describe('StakeholderShowcaseParts', () => {
  it('renders SVG charts and stakeholder showcase rail navigation', () => {
    const entry = STAKEHOLDER_CARD_CATALOG.foundation;
    const card = entry.primaryRooms[0].cards[0];
    const metric = getShowcaseMetric('foundation', card);

    const { container } = render(
      <>
        <ShowcaseSvgChart metric={metric} />
        <StakeholderShowcaseRail
          roleLabel="Foundation"
          profile={SHOWCASE_ROLE_PROFILES.foundation}
          primaryRooms={entry.primaryRooms}
          moreRooms={entry.moreRooms}
          activeRoomKey="home"
          moreOpen={false}
          onSelectRoom={vi.fn()}
          onToggleMore={vi.fn()}
          onOpenGenesis={vi.fn()}
          onOpenCitedMemory={vi.fn()}
        />
      </>,
    );

    expect(container.querySelector('svg')).toBeTruthy();
    expect(
      screen.getByRole('complementary', { name: 'Foundation workspace navigation' }),
    ).toBeInTheDocument();
  });
});
