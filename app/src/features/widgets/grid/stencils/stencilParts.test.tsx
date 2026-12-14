import { fireEvent, render, screen } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import {
  SUMMARY_LINE,
  StencilAvatar,
  StencilButton,
  StencilChip,
  StencilFigure,
  StencilHeadline,
  StencilLine,
  StencilList,
  StencilRow,
  StencilShell,
  StencilStart,
  StencilTile,
  StencilTime,
  StencilZero,
} from './stencilParts';
import type { StencilTone, StencilView } from './stencilTypes';

const VIEW_1X1: StencilView = {
  size: { colSpan: 1, rowSpan: 1 },
  sizeClass: '1x1',
  visibility: 'full',
};
const VIEW_WIDE: StencilView = {
  size: { colSpan: 2, rowSpan: 1 },
  sizeClass: 'wide',
  visibility: 'full',
};
const VIEW_TALL: StencilView = {
  size: { colSpan: 1, rowSpan: 2 },
  sizeClass: 'tall',
  visibility: 'summary',
};

describe('SUMMARY_LINE and StencilShell', () => {
  it('exports the canonical summary line', () => {
    expect(SUMMARY_LINE).toBe('Totals only.');
  });

  it('sets stencil data attributes and switches stack vs side layout on wide cards', () => {
    const { container, rerender } = render(
      <StencilShell kind="figure" view={VIEW_1X1} head={<p>Head</p>} body={<p>Body</p>} />,
    );
    const shell = container.querySelector('[data-stencil="figure"]');
    expect(shell).toHaveAttribute('data-size', '1x1');
    expect(shell).toHaveAttribute('data-visibility', 'full');
    expect(shell).toHaveAttribute('data-layout', 'stack');
    expect(shell).not.toHaveAttribute('data-tight');

    rerender(<StencilShell kind="figure" view={VIEW_WIDE} head={<p>Head</p>} body={<p>Body</p>} />);
    expect(container.querySelector('[data-stencil="figure"]')).toHaveAttribute(
      'data-layout',
      'side',
    );

    rerender(
      <StencilShell kind="figure" view={VIEW_WIDE} head={<p>Head</p>} body={<p>Body</p>} stack />,
    );
    expect(container.querySelector('[data-stencil="figure"]')).toHaveAttribute(
      'data-layout',
      'stack',
    );

    rerender(<StencilShell kind="actions" view={VIEW_WIDE} body={<p>Body only</p>} />);
    expect(container.querySelector('[data-stencil="actions"]')).toHaveAttribute(
      'data-layout',
      'stack',
    );

    rerender(<StencilShell kind="goal" view={VIEW_WIDE} head={<p>Head only</p>} />);
    expect(container.querySelector('[data-stencil="goal"]')).toHaveAttribute(
      'data-layout',
      'stack',
    );
  });

  it('suppresses body on tight 1-row stale cards only when head is present', () => {
    const tightView: StencilView = { ...VIEW_1X1, stale: true };
    const { container, rerender } = render(
      <StencilShell kind="figure" view={tightView} head={<p>Head</p>} body={<p>Hidden body</p>} />,
    );
    expect(container.querySelector('[data-stencil="figure"]')).toHaveAttribute(
      'data-tight',
      'true',
    );
    expect(screen.getByText('Head')).toBeInTheDocument();
    expect(screen.queryByText('Hidden body')).toBeNull();

    rerender(<StencilShell kind="actions" view={tightView} body={<p>Kept body</p>} />);
    expect(container.querySelector('[data-stencil="actions"]')).toHaveAttribute(
      'data-tight',
      'true',
    );
    expect(screen.getByText('Kept body')).toBeInTheDocument();
  });

  it('renders foot only on multi-row cards when foot is provided', () => {
    const { rerender } = render(
      <StencilShell kind="figure" view={VIEW_1X1} head={<p>Head</p>} foot={<p>Foot</p>} />,
    );
    expect(screen.queryByText('Foot')).toBeNull();

    rerender(<StencilShell kind="figure" view={VIEW_TALL} head={<p>Head</p>} foot={<p>Foot</p>} />);
    expect(screen.getByText('Foot')).toBeInTheDocument();

    rerender(<StencilShell kind="figure" view={VIEW_TALL} head={<p>Head</p>} />);
    expect(screen.queryByText('Foot')).toBeNull();
  });
});

describe('StencilChip, StencilFigure, StencilHeadline, and text/media atoms', () => {
  it('renders StencilChip for every tone', () => {
    const tones: readonly StencilTone[] = ['ok', 'warn', 'quiet', 'danger'];
    const { rerender } = render(<StencilChip status={{ label: 'On track', tone: 'ok' }} />);
    for (const tone of tones) {
      rerender(<StencilChip status={{ label: `Label ${tone}`, tone }} />);
      expect(screen.getByText(`Label ${tone}`)).toHaveAttribute('data-tone', tone);
    }
  });

  it('renders StencilFigure with optional unit, data-zero flag, and distinct large class', () => {
    const { container, rerender } = render(<StencilFigure value={{ display: '$48,200' }} />);
    const normalEl = container.firstElementChild;
    expect(normalEl).not.toHaveAttribute('data-zero');
    expect(screen.getByText('$48,200')).toBeInTheDocument();
    const normalClass = normalEl?.className ?? '';

    rerender(<StencilFigure value={{ display: '$0', zero: true, unit: 'held' }} large />);
    const largeEl = container.firstElementChild;
    expect(largeEl).toHaveAttribute('data-zero', 'true');
    expect(screen.getByText('$0')).toBeInTheDocument();
    expect(screen.getByText('held')).toBeInTheDocument();
    expect(largeEl?.className).not.toBe(normalClass);
  });

  it('renders StencilHeadline with and without a status chip', () => {
    const { rerender } = render(<StencilHeadline value={{ display: '12' }} />);
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.queryByText('Due')).toBeNull();

    rerender(
      <StencilHeadline value={{ display: '12' }} status={{ label: 'Due', tone: 'warn' }} large />,
    );
    expect(screen.getByText('Due')).toHaveAttribute('data-tone', 'warn');
  });

  it('renders StencilLine, StencilZero, StencilTile, StencilTime, and StencilAvatar', () => {
    const { container, rerender } = render(
      <div>
        <StencilLine>Regular line</StencilLine>
        <StencilZero>Nothing held</StencilZero>
        <StencilTile icon={Wallet} />
        <StencilTime at="2026-12-07T09:40:00Z">9:40</StencilTime>
        <StencilAvatar name="Maya Chen" />
      </div>,
    );
    expect(screen.getByText('Regular line').tagName).toBe('P');
    const zero = screen.getByText('Nothing held');
    expect(zero.tagName).toBe('P');
    expect(zero).toHaveAttribute('data-zero', 'true');
    expect(container.querySelector('svg')).not.toBeNull();
    const time = screen.getByText('9:40');
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('dateTime', '2026-12-07T09:40:00Z');
    expect(screen.getByText('MC')).toHaveAttribute('data-kind', 'person');

    rerender(<StencilAvatar name="Northside Church" kind="organization" />);
    expect(screen.getByText('NC')).toHaveAttribute('data-kind', 'organization');

    rerender(<StencilAvatar name="Harbor" />);
    expect(screen.getByText('H')).toHaveAttribute('data-kind', 'person');

    rerender(<StencilAvatar name="First Second Third" />);
    expect(screen.getByText('FS')).toBeInTheDocument();

    rerender(<StencilAvatar name="" />);
    expect(container.querySelector('[data-kind="person"]')).toHaveTextContent('');
  });
});

describe('StencilRow, StencilList, StencilButton, and StencilStart', () => {
  it('renders interactive vs static StencilRow with optional spoken, detail, and trail', () => {
    const open = vi.fn();
    const { container, rerender } = render(
      <ul>
        <StencilRow
          title="Approve report"
          detail="Due Friday"
          lead={<span data-testid="lead-mark">!</span>}
          trail={<span>Today</span>}
          spoken="Blocked"
          target={{ period: 'Q4', item: 'rep-1' }}
          open={open}
        />
      </ul>,
    );

    const button = screen.getByRole('button', { name: /Blocked: Approve report/ });
    expect(screen.getByText('Blocked:')).toHaveClass('sr-only');
    expect(screen.getByText('Due Friday')).toBeInTheDocument();
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByTestId('lead-mark').parentElement).toHaveAttribute('aria-hidden', 'true');
    const chev = container.querySelector('svg');
    expect(chev).not.toBeNull();
    expect(chev).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith({ period: 'Q4', item: 'rep-1' });

    rerender(
      <ul>
        <StencilRow title="Static item" lead={<span>*</span>} target={{ item: 'static-1' }} />
      </ul>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.getByText('Static item')).toBeInTheDocument();
  });

  it('omits StencilList when children are empty and renders ul when populated', () => {
    const { container, rerender } = render(<StencilList label="Tasks">{null}</StencilList>);
    expect(container.firstChild).toBeNull();

    rerender(<StencilList label="Tasks">{undefined}</StencilList>);
    expect(container.firstChild).toBeNull();

    rerender(<StencilList label="Tasks">{[]}</StencilList>);
    expect(container.firstChild).toBeNull();

    rerender(
      <StencilList label="Tasks">
        <li>Item 1</li>
      </StencilList>,
    );
    const list = screen.getByRole('list', { name: 'Tasks' });
    expect(list).toHaveTextContent('Item 1');
  });

  it('handles StencilButton across missing action, interactive open, and static states', () => {
    const open = vi.fn();
    const { container, rerender } = render(<StencilButton open={open} />);
    expect(container.firstChild).toBeNull();

    rerender(
      <StencilButton action={{ label: 'Open all', target: { category: 'grants' } }} open={open} />,
    );
    const btn = screen.getByRole('button', { name: 'Open all' });
    expect(btn).toHaveAttribute('data-weight', 'outline');
    fireEvent.click(btn);
    expect(open).toHaveBeenCalledWith({ category: 'grants' });

    rerender(<StencilButton action={{ label: 'Open default' }} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open default' }));
    expect(open).toHaveBeenLastCalledWith(undefined);

    rerender(<StencilButton action={{ label: 'Static action' }} />);
    expect(screen.queryByRole('button')).toBeNull();
    const staticLabel = screen.getByText('Static action');
    expect(staticLabel).toHaveAttribute('data-weight', 'outline');
    expect(staticLabel).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders StencilStart live button vs inert span', () => {
    const run = vi.fn();
    const { rerender } = render(<StencilStart label="Start a program" run={run} live />);
    const btn = screen.getByRole('button', { name: 'Start a program' });
    expect(btn).toHaveAttribute('data-weight', 'solid');
    fireEvent.click(btn);
    expect(run).toHaveBeenCalledTimes(1);

    rerender(<StencilStart label="Start a program" run={run} live={false} />);
    expect(screen.queryByRole('button')).toBeNull();
    const span = screen.getByText('Start a program');
    expect(span).toHaveAttribute('data-weight', 'solid');
    expect(span).toHaveAttribute('aria-hidden', 'true');
  });
});
