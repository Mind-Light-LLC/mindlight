import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

vi.mock('./BriefContent', () => ({
  BriefContent: () => <div data-testid="brief-content" />,
}));

import { BriefDisplay } from './BriefDisplay';

const baseProps = {
  generating: false,
  briefData: null,
  aiEnhanced: false,
  copied: false,
  onCopy: vi.fn(),
  onPrint: vi.fn(),
};

describe('BriefDisplay states', () => {
  it('renders a glass skeleton while generating (the injected spinner is gone)', () => {
    render(<BriefDisplay {...baseProps} generating />);
    expect(screen.getByTestId('brief-skeleton')).toBeInTheDocument();
  });

  it('renders the select-a-donor empty state when nothing is selected', () => {
    render(<BriefDisplay {...baseProps} />);
    expect(screen.getByText('Select a Donor')).toBeInTheDocument();
  });

  it('surfaces a Phil enhancement failure inline with retry, keeping the local brief', () => {
    const onRetryEnhance = vi.fn();
    render(
      <BriefDisplay
        {...baseProps}
        briefData={{ donor: { name: 'A' } }}
        aiError
        onRetryEnhance={onRetryEnhance}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/could not enhance/i);
    expect(screen.getByTestId('brief-content')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetryEnhance).toHaveBeenCalledTimes(1);
  });

  it('renders no error banner when enhancement succeeded', () => {
    render(<BriefDisplay {...baseProps} briefData={{ donor: { name: 'A' } }} aiEnhanced />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
