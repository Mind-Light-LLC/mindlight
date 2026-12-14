import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilLiveToolStepDetail } from './PhilLiveToolStepDetail';
import type { PhilLiveToolStep } from '../../hooks/philLiveToolSteps';

const step = (over: Partial<PhilLiveToolStep>): PhilLiveToolStep => ({
  toolInvocationId: 't1',
  toolName: 'list_open_grants',
  label: 'checking your grants',
  status: 'running',
  toolClass: 'read',
  ...over,
});

describe('PhilLiveToolStepDetail', () => {
  it('renders the Read class label and the per-activity label', () => {
    render(<PhilLiveToolStepDetail step={step({ toolClass: 'read' })} />);
    expect(screen.getByTestId('phil-live-tool-detail')).toHaveAttribute('data-tool-class', 'read');
    expect(screen.getByTestId('phil-live-tool-detail-class')).toHaveTextContent('Read');
    expect(screen.getByText('checking your grants\u2026')).toBeInTheDocument();
  });

  it('renders the Action class label', () => {
    render(
      <PhilLiveToolStepDetail step={step({ toolClass: 'action', label: 'creating an event' })} />,
    );
    expect(screen.getByTestId('phil-live-tool-detail-class')).toHaveTextContent('Action');
    expect(screen.getByTestId('phil-live-tool-detail')).toHaveAttribute(
      'data-tool-class',
      'action',
    );
  });

  it('renders the Skill class label', () => {
    render(
      <PhilLiveToolStepDetail step={step({ toolClass: 'skill', label: 'drafting the LOI' })} />,
    );
    expect(screen.getByTestId('phil-live-tool-detail-class')).toHaveTextContent('Skill');
  });

  it('renders the latency + outcome line on a completed step', () => {
    render(<PhilLiveToolStepDetail step={step({ status: 'done', ok: true, durationMs: 180 })} />);
    expect(screen.getByTestId('phil-live-tool-detail-outcome')).toHaveTextContent(
      'Finished in 0.2s',
    );
  });

  it('renders a failure outcome', () => {
    render(<PhilLiveToolStepDetail step={step({ status: 'done', ok: false })} />);
    expect(screen.getByTestId('phil-live-tool-detail-outcome')).toHaveTextContent('Failed');
  });
});
