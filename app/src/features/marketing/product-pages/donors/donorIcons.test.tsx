import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ChevronIcon, SearchIcon } from './donorIcons';

describe('donorIcons', () => {
  it('renders decorative aria-hidden SVG icons with custom size and stroke width', () => {
    const { container } = render(
      <div>
        <ChevronIcon size={20} width={1.5} className="chevron-icon" />
        <SearchIcon />
      </div>,
    );

    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(2);
    expect(svgs[0].getAttribute('aria-hidden')).toBe('true');
    expect(svgs[0].getAttribute('width')).toBe('20');
    expect(svgs[1].getAttribute('width')).toBe('16');
  });
});
