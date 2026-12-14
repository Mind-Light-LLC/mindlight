import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import IncomeChannelBoard from './IncomeChannelBoard';
import type { IncomeChannel } from './incomeChannelModel';

const mail: IncomeChannel = {
  id: 'mail',
  label: 'Checks',
  blurb: 'Gifts that arrived by mail.',
  amount: null,
  count: 0,
  pendingAmount: null,
  isPromised: false,
  state: 'available',
};

describe('IncomeChannelBoard', () => {
  it('paints Record a gift with scene ink', () => {
    render(<IncomeChannelBoard channels={[mail]} onRecord={vi.fn()} />);
    const button = screen.getByRole('button', { name: /record a gift/i });
    expect(button.style.color).toContain('var(--ml-color-accent-gold-ink');
    expect(button.style.color).not.toMatch(/#fff(?:fff)?/i);
  });
});
