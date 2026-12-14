import { fireEvent, render, screen } from '@testing-library/react';
import { Rocket, Target, Wallet } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSize, CardSizeClass } from '../gridTypes';
import { FigureStencil, GoalStencil, SetupStencil } from './figureStencils';
import type { FigureModel, GoalModel, SetupModel, StencilView } from './stencilTypes';

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};
const EVERY_SIZE = Object.keys(SIZES) as CardSizeClass[];

function view(size: CardSizeClass, visibility: StencilView['visibility'] = 'full'): StencilView {
  return { size: SIZES[size], sizeClass: size, visibility };
}

/** A stencil draws at most one solid button, and only setup draws one. */
const solids = (root: HTMLElement) => root.querySelectorAll('[data-weight="solid"]');

const FIGURE: FigureModel = {
  value: { display: '$48,200' },
  status: { label: 'On track', tone: 'ok' },
  line: 'Across 3 accounts.',
  action: { label: 'See accounts', target: { category: 'accounts' } },
};

describe('FigureStencil', () => {
  it.each(EVERY_SIZE)('draws the number, its chip and its line at %s', (size) => {
    const { container } = render(
      <FigureStencil model={FIGURE} view={view(size)} icon={Wallet} open={vi.fn()} />,
    );
    expect(screen.getByText('$48,200')).toBeInTheDocument();
    expect(screen.getByText('On track')).toBeInTheDocument();
    expect(screen.getByText('Across 3 accounts.')).toBeInTheDocument();
    expect(solids(container)).toHaveLength(0);
  });

  it('says a confirmed zero in words', () => {
    const zero: FigureModel = {
      value: { display: '$0', zero: true },
      line: 'No money is held in an account.',
    };
    render(<FigureStencil model={zero} view={view('1x1')} icon={Wallet} open={vi.fn()} />);
    expect(screen.getByText('$0').closest('[data-zero="true"]')).not.toBeNull();
    expect(screen.getByText('No money is held in an account.')).toBeInTheDocument();
  });

  it('draws its one button on a card two rows tall, opening the pop-up at its target', () => {
    const open = vi.fn();
    render(<FigureStencil model={FIGURE} view={view('tall')} icon={Wallet} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'See accounts' }));
    expect(open).toHaveBeenCalledWith({ category: 'accounts' });
  });

  it('leaves opening to the card on one row, and draws the button still where it cannot open', () => {
    const { rerender } = render(
      <FigureStencil model={FIGURE} view={view('wide')} icon={Wallet} open={vi.fn()} />,
    );
    expect(screen.queryByText('See accounts')).toBeNull();
    rerender(<FigureStencil model={FIGURE} view={view('large')} icon={Wallet} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('See accounts')).toBeInTheDocument();
  });

  it('draws the same totals at summary', () => {
    render(<FigureStencil model={FIGURE} view={view('tall', 'summary')} icon={Wallet} />);
    expect(screen.getByText('$48,200')).toBeInTheDocument();
  });

  it('draws breakdown rows on two-row cards when details are provided', () => {
    const detailed: FigureModel = {
      ...FIGURE,
      details: [
        { label: 'Operating', value: '$32,200' },
        { label: 'Restricted', value: '$16,000' },
      ],
    };
    const { rerender } = render(
      <FigureStencil model={detailed} view={view('1x1')} icon={Wallet} open={vi.fn()} />,
    );
    expect(screen.queryByText('Operating')).toBeNull();
    rerender(<FigureStencil model={detailed} view={view('large')} icon={Wallet} open={vi.fn()} />);
    expect(screen.getByText('Operating')).toBeInTheDocument();
    expect(screen.getByText('$32,200')).toBeInTheDocument();
    expect(screen.getByText('Restricted')).toBeInTheDocument();
  });
});

const GOAL: GoalModel = {
  value: { display: '$84,500' },
  target: 'of $120,000',
  pct: 70,
  line: 'Ends March 31.',
  action: { label: 'See gifts' },
};

describe('GoalStencil', () => {
  it.each(EVERY_SIZE)('draws the ring against the target at %s', (size) => {
    const { container } = render(
      <GoalStencil model={GOAL} view={view(size)} icon={Target} open={vi.fn()} />,
    );
    expect(screen.getByRole('img', { name: '70% of the target' })).toBeInTheDocument();
    expect(screen.getByText('of $120,000')).toBeInTheDocument();
    expect(solids(container)).toHaveLength(0);
  });

  it('says a zero, and a number past the target', () => {
    const zero: GoalModel = { ...GOAL, value: { display: '$0', zero: true }, pct: 0 };
    const { rerender } = render(<GoalStencil model={zero} view={view('tall')} icon={Target} />);
    expect(screen.getByRole('img', { name: '0% of the target' })).toBeInTheDocument();
    expect(screen.getByText('$0').closest('[data-zero="true"]')).not.toBeNull();
    rerender(<GoalStencil model={{ ...GOAL, pct: 130 }} view={view('tall')} icon={Target} />);
    expect(screen.getByRole('img', { name: '130% of the target' })).toBeInTheDocument();
  });

  it('leaves its line off a 1x1 card, where the ring and the number fill it', () => {
    const { rerender } = render(<GoalStencil model={GOAL} view={view('1x1')} icon={Target} />);
    expect(screen.queryByText('Ends March 31.')).toBeNull();
    rerender(<GoalStencil model={GOAL} view={view('wide')} icon={Target} />);
    expect(screen.getByText('Ends March 31.')).toBeInTheDocument();
  });

  it('fills two-row goal cards with a progress bar and breakdown rows instead of blank whitespace', () => {
    const { rerender } = render(
      <GoalStencil model={GOAL} view={view('wide')} icon={Target} open={vi.fn()} />,
    );
    expect(screen.queryByTestId('goal-tall-breakdown')).toBeNull();
    rerender(<GoalStencil model={GOAL} view={view('large')} icon={Target} open={vi.fn()} />);
    expect(screen.getByTestId('goal-tall-breakdown')).toBeInTheDocument();
    expect(screen.getByText('70% complete')).toBeInTheDocument();
    expect(screen.getByText('30% to goal')).toBeInTheDocument();
  });
});

const SETUP: SetupModel = {
  title: 'Start your first program',
  message: 'Pick a template to begin.',
  start: { label: 'Start a program', run: () => undefined },
  steps: [
    { label: 'Name the program', done: true },
    { label: 'Say who it serves', done: false },
  ],
};

describe('SetupStencil', () => {
  it.each(EVERY_SIZE)('draws one solid button at %s, which starts and does not open', (size) => {
    const run = vi.fn();
    const open = vi.fn();
    const model = { ...SETUP, start: { label: 'Start a program', run } };
    const { container } = render(
      <SetupStencil model={model} view={view(size)} icon={Rocket} open={open} />,
    );
    expect(solids(container)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Start a program' }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps the message past one cell and the steps on two rows', () => {
    const { rerender } = render(
      <SetupStencil model={SETUP} view={view('1x1')} icon={Rocket} open={vi.fn()} />,
    );
    expect(screen.getByText('Start your first program')).toBeInTheDocument();
    expect(screen.queryByText('Pick a template to begin.')).toBeNull();
    expect(screen.queryByText('Name the program')).toBeNull();
    rerender(<SetupStencil model={SETUP} view={view('large')} icon={Rocket} open={vi.fn()} />);
    expect(screen.getByText('Pick a template to begin.')).toBeInTheDocument();
    expect(screen.getByText('Name the program')).toHaveTextContent('Done: Name the program');
    expect(screen.getByText('Say who it serves')).toHaveTextContent('To do: Say who it serves');
  });

  it('draws the button still where the card cannot open', () => {
    const { container } = render(<SetupStencil model={SETUP} view={view('tall')} icon={Rocket} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(solids(container)).toHaveLength(1);
  });
});
