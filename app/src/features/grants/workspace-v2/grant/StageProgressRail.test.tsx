import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { OPEN_MEMORY_HUB_EVENT } from '@lib/openMemoryHub';
import StageProgressRail from './StageProgressRail';

describe('StageProgressRail', () => {
  it('keeps the tabs contract the LiquidTabs bar had', () => {
    render(<StageProgressRail activeStage="answers" onSelect={vi.fn()} progress={{}} />);
    expect(screen.getByRole('tablist', { name: 'Grant stage' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Questions' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Audit' })).toHaveAttribute('aria-selected', 'false');
    // Roving tabindex: the selected tab is the only tab stop.
    expect(screen.getByRole('tab', { name: 'Questions' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Audit' })).toHaveAttribute('tabindex', '-1');
  });

  /**
   * `tests/e2e/07-grant-workspace.spec.js` finds the rail by this test id and
   * then looks for the tablist INSIDE it, so the id and that nesting are a
   * contract with a spec no gate runs: e2e is hand-run, and the last time a
   * grants selector was deleted the spec kept reporting green for weeks. The
   * other six selectors that spec depends on were already held by a component
   * test; this was the one that was not.
   */
  it('exposes the test id the e2e spec reaches for, wrapping the tablist', () => {
    render(<StageProgressRail activeStage="answers" onSelect={vi.fn()} progress={{}} />);
    const rail = screen.getByTestId('stage-progress-rail');
    expect(within(rail).getByRole('tablist', { name: 'Grant stage' })).toBeInTheDocument();
  });

  it('selects a stage on click', () => {
    const onSelect = vi.fn();
    render(<StageProgressRail activeStage="answers" onSelect={onSelect} progress={{}} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Requirements' }));
    expect(onSelect).toHaveBeenCalledWith('requirements');
  });

  it('moves selection with the arrow keys, wrapping at both ends', () => {
    const onSelect = vi.fn();
    render(<StageProgressRail activeStage="requirements" onSelect={onSelect} progress={{}} />);
    const first = screen.getByRole('tab', { name: 'Requirements' });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenCalledWith('eligibility');
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(onSelect).toHaveBeenCalledWith('audit');
    fireEvent.keyDown(first, { key: 'End' });
    expect(onSelect).toHaveBeenCalledWith('audit');
    fireEvent.keyDown(first, { key: 'Home' });
    expect(onSelect).toHaveBeenCalledWith('requirements');
  });

  it('announces real progress, not the tab the reader is on', () => {
    const { rerender } = render(
      <StageProgressRail activeStage="audit" onSelect={vi.fn()} progress={{}} />,
    );
    // Viewing the last stage does not make the grant complete.
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');

    rerender(
      <StageProgressRail
        activeStage="requirements"
        onSelect={vi.fn()}
        progress={{
          requirementCount: 6,
          hasEligibilityTrail: true,
          sectionsTotal: 2,
          sectionsDone: 2,
          status: 'submitted',
        }}
      />,
    );
    // Viewing the first stage does not undo work that is really done.
    expect(Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))).toBeGreaterThan(
      0,
    );
  });

  it('states the progress in words as well as in the bar', () => {
    render(
      <StageProgressRail
        activeStage="answers"
        onSelect={vi.fn()}
        progress={{
          requirementCount: 2,
          hasEligibilityTrail: true,
          sectionsTotal: 5,
          sectionsDone: 1,
        }}
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveTextContent(
      'Drafting: 1 of 5 deliverables done.',
    );
  });

  it('dispatches openMemoryHub("audit") when clicking the Audit stage', () => {
    const onSelect = vi.fn();
    const events: CustomEvent[] = [];
    const handler = (event: Event) => events.push(event as CustomEvent);
    window.addEventListener(OPEN_MEMORY_HUB_EVENT, handler);
    try {
      render(<StageProgressRail activeStage="answers" onSelect={onSelect} progress={{}} />);
      fireEvent.click(screen.getByRole('tab', { name: 'Audit' }));
      expect(onSelect).toHaveBeenCalledWith('audit');
      expect(events).toHaveLength(1);
      expect(events[0]?.detail).toEqual({ tab: 'audit' });
    } finally {
      window.removeEventListener(OPEN_MEMORY_HUB_EVENT, handler);
    }
  });

  it('renders applicationTitle, applicationSubtitle, and readinessLines in the rail', () => {
    render(
      <StageProgressRail
        activeStage="answers"
        onSelect={vi.fn()}
        progress={{}}
        applicationTitle="California Community Foundation"
        applicationSubtitle="$150,000 · Due Jun 30 · 28 days"
        readinessLines={['5 of 8 questions answered', '2 of 4 narrative sections drafted']}
      />,
    );
    expect(screen.getByText('California Community Foundation')).toBeInTheDocument();
    expect(screen.getByText('$150,000 · Due Jun 30 · 28 days')).toBeInTheDocument();
    expect(screen.getByText('5 of 8 questions answered')).toBeInTheDocument();
    expect(screen.getByText('2 of 4 narrative sections drafted')).toBeInTheDocument();
  });
});
