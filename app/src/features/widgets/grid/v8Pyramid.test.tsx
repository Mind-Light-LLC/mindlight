import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { V8Pyramid } from './v8Pyramid';
import { assertZeroBubbleOverflow } from './stencils/stencilLayout';

describe('V8Pyramid', () => {
  it('renders narrow tier labels outside the right edge and wide labels inside', () => {
    const { container } = render(
      <V8Pyramid
        label="Gift pyramid"
        tiers={[
          { tier: '$1M+', widthPct: 20, giftsLabel: '1 gift', amountLabel: '$1M', status: 'Open' },
          {
            tier: '$100K+',
            widthPct: 60,
            giftsLabel: '4 gifts',
            amountLabel: '$400K',
            status: 'Active',
            active: true,
          },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: 'Gift pyramid' })).toBeInTheDocument();
    expect(screen.getByTestId('v8-pyramid-outside-label')).toHaveTextContent('$1M+ \u00b7 $1M');
    expect(container.querySelector('[data-label-placement="inside"]')).toHaveTextContent(
      '$100K+ \u00b7 $400K',
    );
    assertZeroBubbleOverflow(container);
  });
});
