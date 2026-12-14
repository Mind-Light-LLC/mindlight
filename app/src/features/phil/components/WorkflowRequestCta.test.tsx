import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { WorkflowRequestCta } from './WorkflowRequestCta';

const openFlagIt = vi.fn();
vi.mock('@features/flags', () => ({
  hasFlagItHost: () => true,
  openFlagIt: (detail: unknown) => openFlagIt(detail),
}));

describe('WorkflowRequestCta', () => {
  it('offers a reviewed feature idea using the original request', () => {
    render(
      <WorkflowRequestCta
        nonprofitId="org-1"
        conversationId="conversation-1"
        promptHash="run-1"
        promptExcerpt="I want Phil to compare two grant budgets"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Suggest a feature' }));

    expect(openFlagIt).toHaveBeenCalledWith({
      source: 'phil',
      suggestedLine: 'I want Phil to compare two grant budgets',
      suggestedSeverity: 'idea',
    });
    expect(screen.queryByText(/logged your workflow idea/i)).not.toBeInTheDocument();
  });
});
