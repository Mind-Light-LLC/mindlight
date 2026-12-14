import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilLiveToolSteps } from './PhilLiveToolSteps';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';

const step = (over: Partial<PhilLiveToolStep>): PhilLiveToolStep => ({
  toolInvocationId: 't1',
  toolName: 'list_open_grants',
  label: 'checking your grants',
  status: 'running',
  toolClass: 'read',
  ...over,
});

describe('PhilLiveToolSteps', () => {
  it('renders nothing for an empty step list', () => {
    const { container } = render(<PhilLiveToolSteps steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a row with its class affordance and the chevron toggles the detail', () => {
    render(<PhilLiveToolSteps steps={[step({})]} />);
    const toggle = screen.getByTestId('phil-live-tool-row-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('checking your grants');
    // Detail is collapsed initially.
    expect(screen.queryByTestId('phil-live-tool-detail')).toBeNull();

    // Expand -> the detail (with the class label) appears.
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const detail = screen.getByTestId('phil-live-tool-detail');
    expect(within(detail).getByTestId('phil-live-tool-detail-class')).toHaveTextContent('Read');

    // Collapse -> the detail goes away.
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('is one grouped polite log under a "What Phil is doing" caption, separators between rows', () => {
    render(
      <PhilLiveToolSteps
        steps={[step({ toolInvocationId: 'a' }), step({ toolInvocationId: 'b', status: 'done' })]}
      />,
    );
    const log = screen.getByRole('log', { name: 'What Phil is doing' });
    expect(log).toHaveAttribute('aria-live', 'polite');
    expect(within(log).getAllByTestId('phil-live-tool-row')).toHaveLength(2);
    expect(screen.getByTestId('phil-live-tool-steps')).toHaveTextContent('What Phil is doing');
  });

  it('renders one toggle per step', () => {
    render(
      <PhilLiveToolSteps
        steps={[
          step({ toolInvocationId: 'a', toolClass: 'read' }),
          step({ toolInvocationId: 'b', toolClass: 'action', label: 'creating an event' }),
        ]}
      />,
    );
    expect(screen.getAllByTestId('phil-live-tool-row-toggle')).toHaveLength(2);
  });
});
