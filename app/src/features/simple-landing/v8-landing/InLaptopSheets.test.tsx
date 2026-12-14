import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InLaptopSheets } from './InLaptopSheets';

describe('InLaptopSheets', () => {
  it('renders in-laptop info sheet and calls onCloseInfo when dismissed', () => {
    const onCloseInfo = vi.fn();
    render(
      <InLaptopSheets
        resolvedInfo={{
          title: 'Memory and files · Board',
          rows: [['FY25 Form 990', 'Indexed']],
        }}
        onCloseInfo={onCloseInfo}
      />,
    );

    expect(screen.getByTestId('in-laptop-info-sheet')).toBeInTheDocument();
    expect(screen.getByText('FY25 Form 990')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(onCloseInfo).toHaveBeenCalledTimes(1);
  });
});
