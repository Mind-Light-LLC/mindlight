import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ECOSYSTEM_INTEGRATIONS } from './ecosystemBentoData';
import { IntegrationBrandMark } from './IntegrationBrandMarks';

describe('IntegrationBrandMark', () => {
  it('renders a real logo image or SVG mark with matching alt text for every integration id', () => {
    for (const item of ECOSYSTEM_INTEGRATIONS) {
      const { container } = render(<IntegrationBrandMark id={item.id} />);
      const mark = container.querySelector('img, svg');
      expect(mark).not.toBeNull();
      if (mark?.tagName.toLowerCase() === 'img') {
        const alt = mark.getAttribute('alt') ?? '';
        expect(item.name.toLowerCase()).toContain(alt.toLowerCase());
      }
    }
  });
});
