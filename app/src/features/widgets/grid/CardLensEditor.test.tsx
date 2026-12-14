import { fireEvent, render, screen } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { CardLensEditor, buildForkPrompt } from './CardLensEditor';
import type { CardModule } from './cardModule';
import { cardSize as s, defineCard } from './cardSizes';

const sampleModule: CardModule = {
  card: defineCard({
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    size: { min: s(1, 1), max: s(4, 2) },
  }),
  icon: Wallet,
  popup: { size: 'wide', sentence: 'Four months runway.' },
  useCardState: () => ({ status: 'ready' }),
  stencil: { kind: 'figure', useModel: () => ({ value: { display: '4 mo' }, line: '' }) },
  expanded: {
    kind: 'dossier-split',
    useModel: () => ({
      listTitle: 'Runway',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: '',
    }),
  },
};

describe('CardLensEditor', () => {
  it('formats fork prompts cleanly from modified and baseline fields', () => {
    expect(
      buildForkPrompt({
        baseTitle: 'Cash on hand',
        draftTitle: 'Cash on hand',
        filterQuery: '',
        window: 'all_active',
        mark: 'default',
      }),
    ).toBe('Create a card based on "Cash on hand".');

    expect(
      buildForkPrompt({
        baseTitle: 'Cash on hand',
        draftTitle: 'Housing reserve',
        filterQuery: 'restricted',
        window: 'fiscal_year',
        mark: 'rings',
      }),
    ).toBe(
      'Create a card based on "Cash on hand" titled "Housing reserve" focused on restricted for fiscal year as donut.',
    );
  });

  it('saves personal/org patches and resets baseline', () => {
    const onSavePersonal = vi.fn();
    const onSaveOrg = vi.fn();
    const onReset = vi.fn();

    render(
      <CardLensEditor
        module={sampleModule}
        override={null}
        philAuthority="approve"
        canSaveForOrg
        onSavePersonal={onSavePersonal}
        onSaveOrg={onSaveOrg}
        onReset={onReset}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '30 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Meters' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save for me' }));
    expect(onSavePersonal).toHaveBeenCalledWith(
      expect.objectContaining({
        window: 'next_30_days',
        markOverride: 'meters',
        philAuthority: 'approve',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Save for org' }));
    expect(onSaveOrg).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});
