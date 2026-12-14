import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardLensBar } from './CardLensBar';
import { readCardLensOverride } from './cardLensStore';
import type { CardModule } from './cardModule';
import { cardSize as s, defineCard } from './cardSizes';
import { PHIL_CARD_COMMAND_EVENT, type PhilCardCommandDetail } from './usePhilCardCommands';

const runwayModule: CardModule = {
  card: defineCard({
    key: 'runway',
    title: 'Cash on hand',
    page: 'finances',
    group: 'money-totals',
    size: { min: s(1, 1), max: s(4, 2) },
  }),
  icon: Wallet,
  popup: { size: 'wide', sentence: 'Enough for four months.' },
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

describe('CardLensBar', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Tune card toggle without cosmetic Suggest, Approve, or Auto authority pills', () => {
    render(<CardLensBar module={runwayModule} orgKey="org-1" />);
    const tuneBtn = screen.getByRole('button', { name: 'Tune card' });
    expect(tuneBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: /How much Phil does here/i })).toBeNull();
    expect(screen.queryByTestId('card-lens-phil-suggest')).toBeNull();
    expect(screen.queryByTestId('card-lens-phil-approve')).toBeNull();
    expect(screen.queryByTestId('card-lens-phil-auto')).toBeNull();
  });

  it('expands Tune card controls, saves personal/org overrides, forks, asks Phil, and resets', async () => {
    const onAskPhil = vi.fn();
    const receivedCommands: PhilCardCommandDetail[] = [];
    const onCommand = (e: Event) => {
      if (e instanceof CustomEvent) receivedCommands.push(e.detail as PhilCardCommandDetail);
    };
    window.addEventListener(PHIL_CARD_COMMAND_EVENT, onCommand);

    const { rerender } = render(
      <CardLensBar
        module={runwayModule}
        orgKey="org-1"
        viewer={{ tier: 3, role: 'staff' }}
        onAskPhil={onAskPhil}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tune card' }));
    expect(await screen.findByRole('button', { name: 'Save for org' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Card title'), {
      target: { value: 'Restricted reserve' },
    });
    fireEvent.change(screen.getByLabelText('Focus filter'), {
      target: { value: 'Housing fund' },
    });
    fireEvent.change(screen.getByLabelText('Summary note'), {
      target: { value: 'Next quarter reserve target.' },
    });
    fireEvent.click(screen.getByRole('button', { name: '90 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bars' }));

    fireEvent.click(screen.getByRole('button', { name: 'Save for me' }));
    expect(readCardLensOverride('finances', 'runway', 'org-1')).toMatchObject({
      title: 'Restricted reserve',
      filterQuery: 'Housing fund',
      sentence: 'Next quarter reserve target.',
      window: 'next_90_days',
      markOverride: 'bars',
      scope: 'personal',
    });
    expect(screen.getByTestId('card-lens-customized-badge')).toHaveTextContent('Customized');

    rerender(
      <CardLensBar
        module={runwayModule}
        orgKey="org-1"
        viewer={{ tier: 0, role: 'owner' }}
        onAskPhil={onAskPhil}
      />,
    );
    expect(screen.getByRole('button', { name: 'Save for org' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Save for org' }));
    expect(readCardLensOverride('finances', 'runway', 'org-1')?.scope).toBe('org');
    expect(screen.getByTestId('card-lens-customized-badge')).toHaveTextContent('Org lens');

    fireEvent.click(screen.getByRole('button', { name: 'Fork as new card' }));
    expect(receivedCommands).toHaveLength(1);
    expect(receivedCommands[0]).toMatchObject({
      action: 'fork',
      page: 'finances',
      cardKey: 'runway',
      title: 'Restricted reserve',
    });
    expect(receivedCommands[0]?.action === 'fork' ? receivedCommands[0].prompt : '').toContain(
      'Housing fund',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask Phil to reshape' }));
    expect(onAskPhil).toHaveBeenCalledWith(runwayModule);

    fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
    expect(readCardLensOverride('finances', 'runway', 'org-1')).toBeNull();
    expect(screen.queryByTestId('card-lens-customized-badge')).toBeNull();

    window.removeEventListener(PHIL_CARD_COMMAND_EVENT, onCommand);
  });
});
